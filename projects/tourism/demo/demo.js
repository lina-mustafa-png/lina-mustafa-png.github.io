'use strict';

const $ = id => document.getElementById(id);

const { schema, queries } = TOURISM_DATA;

let data = structuredClone(TOURISM_DATA.tables);
let activeReport = 0;

const money = number => Number(number).toLocaleString('en-US', {
  style: 'currency',
  currency: 'USD'
});

const by = (table, key, value) =>
  data[table].find(row => row[key] === value);

const nameSort = (a, b) =>
  String(a).localeCompare(String(b), 'en');

const nextId = (table, key) =>
  Math.max(0, ...data[table].map(row => row[key])) + 1;


// CREATE HTML ELEMENTS

function node(tag, text = '', className = '') {

  const element = document.createElement(tag);

  if (text !== '') {
    element.textContent = text;
  }

  if (className) {
    element.className = className;
  }

  return element;

}


// DASHBOARD METRICS

function metrics() {

  const items = [
    [data.tour.length, 'Tours'],
    [data.booking.length, 'Bookings'],
    [data.payment.length, 'Payments'],
    [Object.keys(schema).length, 'Relational tables']
  ];

  $('metrics').replaceChildren(

    ...items.map(([number, label]) => {

      const card = node('div', '', 'metric');

      card.append(
        node('strong', number),
        node('span', label)
      );

      return card;

    })

  );

}


// DISPLAY DATABASE TABLES

function table(target, headers, rows) {

  target.replaceChildren();

  const tbl = node('table', '', 'data-table');

  const head = node('thead');
  const body = node('tbody');
  const tr = node('tr');

  headers.forEach(header => {

    const th = node('th', header);

    th.scope = 'col';

    tr.append(th);

  });

  head.append(tr);

  rows.forEach(row => {

    const line = node('tr');

    row.forEach(value => {

      line.append(
        node(
          'td',
          value === null || value === undefined
            ? '—'
            : value
        )
      );

    });

    body.append(line);

  });

  tbl.append(head, body);

  target.append(tbl);

  if (!rows.length) {

    target.append(
      node('p', 'No matching records.', 'empty')
    );

  }

}


// SQL REPORT SIMULATION

// These five reports reproduce the original SQL logic
// using in-memory JavaScript data, rather than Oracle.

function report(index) {

  const tours = data.tour;
  const payments = data.payment;

  switch (index) {

    // REPORT 1: TOURS AND DESTINATIONS

    case 0: {

      const rows = data.tour_visits.map(visit => {

        const tour = by(
          'tour',
          'TourID',
          visit.TourID
        );

        const destination = by(
          'destination',
          'DestinationID',
          visit.DestinationID
        );

        return [
          tour.TourName,
          destination.City,
          destination.Country
        ];

      }).sort((a, b) =>
        nameSort(a[0], b[0]) ||
        nameSort(a[2], b[2]) ||
        nameSort(a[1], b[1])
      );

      return [
        ['Tour Name', 'City', 'Country'],
        rows
      ];

    }


    // REPORT 2: TOURS WITH MORE THAN FOUR TRAVELLERS

    case 1: {

      const totals = new Map();

      data.booking
        .filter(booking => booking.Status !== 'Cancelled')
        .forEach(booking => {

          const departure = by(
            'departure',
            'DepartureID',
            booking.DepartureID
          );

          const tour = by(
            'tour',
            'TourID',
            departure.TourID
          );

          totals.set(
            tour.TourName,
            (totals.get(tour.TourName) || 0) +
            booking.NumTravellers
          );

        });

      return [

        ['Tour Name', 'Total Travellers'],

        [...totals]
          .filter(row => row[1] > 4)
          .sort((a, b) =>
            b[1] - a[1] ||
            nameSort(a[0], b[0])
          )

      ];

    }


    // REPORT 3: PAYMENT DETAILS BY METHOD

    case 2: {

      const details = [

        ...data.card_payment.map(row => [
          row.PaymentID,
          row.CardType + ' ending in ' + row.LastFour
        ]),

        ...data.bank_transfer.map(row => [
          row.PaymentID,
          row.BankRef
        ]),

        ...data.cash_payment.map(row => [
          row.PaymentID,
          'Received by ' + row.ReceivedBy
        ])

      ];

      const rows = details.map(([id, detail]) => {

        const payment = by(
          'payment',
          'PaymentID',
          id
        );

        return [
          id,
          payment.Method,
          money(payment.Amount),
          detail
        ];

      }).sort((a, b) => a[0] - b[0]);

      return [

        ['Payment ID', 'Method', 'Amount', 'Details'],

        rows

      ];

    }


    // REPORT 4: PAYMENTS ABOVE AVERAGE

    case 3: {

      const mean =
        payments.reduce(
          (sum, row) => sum + row.Amount,
          0
        ) / payments.length;

      return [

        ['Payment ID', 'Method', 'Amount'],

        payments
          .filter(row => row.Amount > mean)
          .sort((a, b) => b.Amount - a.Amount)
          .map(row => [
            row.PaymentID,
            row.Method,
            money(row.Amount)
          ])

      ];

    }


    // REPORT 5: TOUR PRICE AND GUIDE SUMMARY

    case 4: {

      const groups = new Map();

      data.guide_tour.forEach(link => {

        const tour = tours.find(
          row => row.TourID === link.TourID
        );

        const key = JSON.stringify([
          tour.TourName,
          tour.Price
        ]);

        if (!groups.has(key)) {

          groups.set(key, [
            tour.TourName,
            tour.Price,
            0
          ]);

        }

        groups.get(key)[2]++;

      });

      return [

        ['Tour Name', 'Price', 'Guides Available'],

        [...groups.values()]
          .sort((a, b) => b[1] - a[1])
          .map(row => [
            row[0],
            money(row[1]),
            row[2]
          ])

      ];

    }

    default:

      return [[], []];

  }

}


// RUN SELECTED REPORT

function runReport() {

  const [columns, rows] = report(activeReport);

  table(
    $('report-results'),
    columns,
    rows
  );

  $('result-status').textContent =
    rows.length +
    ' row' +
    (rows.length === 1 ? '' : 's') +
    ' returned · demo data';

}


// SELECT A REPORT

function chooseReport(index) {

  activeReport = index;

  const query = queries[index];

  $('report-title').textContent = query.title;

  $('report-description').textContent = query.description;

  $('technique').textContent = query.technique;

  $('query-code').textContent = query.sql;

  $('report-list')
    .querySelectorAll('button')
    .forEach((button, i) => {

      button.setAttribute(
        'aria-pressed',
        String(i === index)
      );

    });

  runReport();

}

queries.forEach((query, i) => {

  const button = node('button', query.title);

  button.type = 'button';

  button.append(
    node('small', query.technique)
  );

  button.onclick = () => chooseReport(i);

  $('report-list').append(button);

});

$('run-query').onclick = runReport;


// COPY SQL QUERY

$('copy-query').onclick = async () => {

  try {

    await navigator.clipboard.writeText(
      queries[activeReport].sql
    );

    $('copy-query').textContent = 'Copied!';

    setTimeout(() => {

      $('copy-query').textContent = 'Copy SQL';

    }, 1400);

  } catch {

    $('result-status').textContent =
      'Select the SQL text to copy it manually.';

  }

};


// DASHBOARD TAB NAVIGATION

function view(name) {

  document.querySelectorAll('.view').forEach(section => {

    section.hidden = section.id !== name;

  });

  document.querySelectorAll('[data-view]').forEach(button => {

    if (button.dataset.view === name) {

      button.setAttribute('aria-current', 'page');

    } else {

      button.removeAttribute('aria-current');

    }

  });

  if (name === 'records') browse();

  if (name === 'entry') buildForm();

  if (name === 'schema') renderSchema();

  if (name === 'reports') runReport();

}

document.querySelectorAll('[data-view]').forEach(button => {

  button.onclick = () => view(button.dataset.view);

});


// BROWSE DATABASE TABLES

function option(value, label = value) {

  const element = node('option', label);

  element.value = value;

  return element;

}

Object.keys(schema).forEach(name => {

  $('browse-table').append(
    option(name, name.toUpperCase())
  );

});

$('browse-table').value = 'tour';

$('browse-table').onchange = browse;

function browse() {

  const name = $('browse-table').value;

  const columns = schema[name].columns.map(
    column => column.name
  );

  table(

    $('table-results'),

    columns,

    data[name].map(row =>
      columns.map(column => row[column])
    )

  );

  $('table-count').textContent =
    data[name].length +
    ' records in ' +
    name.toUpperCase();

}


// DATA ENTRY FORMS

const form = $('entry-form');

function field(label, name, type = 'text', options = {}) {

  const group = node('label', label);

  const input = node(
    type === 'select' ? 'select' : 'input'
  );

  input.name = name;

  input.id = 'input-' + name;

  if (type === 'select') {

    options.items.forEach(([value, text]) => {

      input.append(option(value, text));

    });

  } else {

    input.type = type;

  }

  if (options.min !== undefined) {
    input.min = options.min;
  }

  if (options.max !== undefined) {
    input.max = options.max;
  }

  if (options.step !== undefined) {
    input.step = options.step;
  }

  if (options.maxLength) {
    input.maxLength = options.maxLength;
  }

  if (options.pattern) {
    input.pattern = options.pattern;
  }

  if (options.value !== undefined) {
    input.value = options.value;
  }

  input.required = options.required !== false;

  group.htmlFor = input.id;

  group.append(input);

  form.append(group);

  return input;

}


const choices = (table, key, display) =>

  data[table].map(row => [
    row[key],
    display(row)
  ]);


// BUILD FORM BASED ON SELECTED RECORD TYPE

function buildForm() {

  form.replaceChildren();

  $('form-status').textContent = '';

  const type = $('entry-type').value;


  // NEW TOUR

  if (type === 'tour') {

    field('Tour name', 'name', 'text', {
      maxLength: 60
    });

    field('Price ($)', 'price', 'number', {
      min: 0,
      max: 999999.99,
      step: .01
    });

    field('Description', 'description', 'text', {
      maxLength: 500,
      required: false
    });

    field('Destination', 'destination', 'select', {

      items: choices(
        'destination',
        'DestinationID',
        row => row.City + ', ' + row.Country
      )

    });

    field('Guide (optional)', 'guide', 'select', {

      items: [

        ['', 'No guide'],

        ...choices('tour_guide', 'PersonID', row => {

          const person = by(
            'person',
            'PersonID',
            row.PersonID
          );

          return person.FirstName + ' ' + person.LastName;

        })

      ],

      required: false

    });


  // NEW CUSTOMER

  } else if (type === 'customer') {

    field('Fictional first name', 'first', 'text', {
      maxLength: 30
    });

    field('Fictional last name', 'last', 'text', {
      maxLength: 30
    });

    field('Loyalty tier', 'tier', 'select', {

      items: [
        ['Bronze', 'Bronze'],
        ['Silver', 'Silver'],
        ['Gold', 'Gold'],
        ['', 'None']
      ],

      required: false

    });


  // NEW BOOKING

  } else if (type === 'booking') {

    field('Customer', 'customer', 'select', {

      items: choices('customer', 'PersonID', row => {

        const person = by(
          'person',
          'PersonID',
          row.PersonID
        );

        return (
          person.FirstName +
          ' ' +
          person.LastName +
          ' (#' +
          row.PersonID +
          ')'
        );

      })

    });

    field('Departure', 'departure', 'select', {

      items: choices(
        'departure',
        'DepartureID',
        row =>

          by('tour', 'TourID', row.TourID).TourName +
          ' · ' +
          row.StartDate

      )

    });

    field('Number of travellers', 'travellers', 'number', {
      min: 1,
      max: 999,
      value: 1,
      step: 1
    });

    field('Status', 'status', 'select', {

      items: [

        ['Pending', 'Pending'],
        ['Confirmed', 'Confirmed'],
        ['Cancelled', 'Cancelled']

      ]

    });


  // NEW PAYMENT

  } else {

    field('Booking', 'booking', 'select', {

      items: choices(
        'booking',
        'BookingID',
        row =>

          '#' +
          row.BookingID +
          ' · ' +

          by(
            'tour',
            'TourID',
            by(
              'departure',
              'DepartureID',
              row.DepartureID
            ).TourID
          ).TourName
      )

    });

    field('Amount ($)', 'amount', 'number', {
      min: .01,
      max: 99999999.99,
      step: .01
    });

    const method = field(
      'Payment method',
      'method',
      'select',
      {

        items: [

          ['Card', 'Card'],
          ['Bank Transfer', 'Bank Transfer'],
          ['Cash', 'Cash']

        ]

      }

    );

    const detail = node(
      'label',
      'Sample subtype details'
    );

    const text = node('input');

    text.readOnly = true;

    detail.append(text);

    form.append(detail);

    function showDetails() {

      text.value =

        method.value === 'Card'

          ? 'Demo Visa · ending in 0000'

          : method.value === 'Bank Transfer'

            ? 'Demo bank reference'

            : 'Demo Staff';

    }

    method.onchange = showDetails;

    showDetails();

  }

  const submit = node(
    'button',
    'Add ' + type,
    'primary'
  );

  submit.type = 'submit';

  form.append(submit);

}

$('entry-type').onchange = buildForm;


// SUBMIT NEW DATABASE RECORDS

form.onsubmit = event => {

  event.preventDefault();

  const values = Object.fromEntries(
    new FormData(form)
  );

  const type = $('entry-type').value;

  const date = new Date()
    .toISOString()
    .slice(0, 10);

  try {


    // INSERT TOUR

    if (type === 'tour') {

      const name = values.name.trim();

      if (!name) {
        throw Error('Enter a tour name.');
      }

      const id = nextId('tour', 'TourID');

      data.tour.push({

        TourID: id,
        TourName: name,
        Price: Number(values.price),
        Description: values.description.trim() || null

      });

      data.tour_visits.push({

        TourID: id,
        DestinationID: Number(values.destination)

      });

      if (values.guide) {

        data.guide_tour.push({

          GuidePersonID: Number(values.guide),
          TourID: id

        });

      }


    // INSERT CUSTOMER

    } else if (type === 'customer') {

      const first = values.first.trim();

      const last = values.last.trim();

      if (!first || !last) {
        throw Error('Enter both fictional names.');
      }

      const id = nextId('person', 'PersonID');

      data.person.push({

        PersonID: id,
        FirstName: first,
        LastName: last,
        Email: 'demo-' + id + '@example.test',
        Phone: null

      });

      data.customer.push({

        PersonID: id,
        LoyaltyTier: values.tier || null

      });


    // INSERT BOOKING

    } else if (type === 'booking') {

      const departure = by(

        'departure',

        'DepartureID',

        Number(values.departure)

      );

      const used = data.booking
        .filter(booking =>

          booking.DepartureID === departure.DepartureID &&
          booking.Status !== 'Cancelled'

        )
        .reduce(
          (total, booking) => total + booking.NumTravellers,
          0
        );

      if (

        values.status !== 'Cancelled' &&

        used + Number(values.travellers) > departure.Capacity

      ) {

        throw Error('Not enough seats on this departure.');

      }

      data.booking.push({

        BookingID: nextId('booking', 'BookingID'),
        CustomerPersonID: Number(values.customer),
        DepartureID: departure.DepartureID,
        BookingDate: date,
        NumTravellers: Number(values.travellers),
        Status: values.status

      });


    // INSERT PAYMENT

    } else {

      const id = nextId('payment', 'PaymentID');

      data.payment.push({

        PaymentID: id,
        BookingID: Number(values.booking),
        Amount: Number(values.amount),
        Method: values.method,
        PaymentDate: date

      });

      // Create exactly one matching payment subtype.

      if (values.method === 'Card') {

        data.card_payment.push({

          PaymentID: id,
          CardType: 'Visa',
          LastFour: '0000'

        });

      } else if (values.method === 'Bank Transfer') {

        data.bank_transfer.push({

          PaymentID: id,
          BankRef: 'DEMO-REF-' + id

        });

      } else {

        data.cash_payment.push({

          PaymentID: id,
          ReceivedBy: 'Demo Staff'

        });

      }

    }

    metrics();

    buildForm();

    $('form-status').textContent =
      'Record added successfully. Browse tables or run a report to see the updated data.';

  } catch (error) {

    $('form-status').textContent = error.message;

  }

};


// DATABASE SCHEMA VIEW

function renderSchema() {

  const query = $('schema-search')
    .value
    .trim()
    .toLowerCase();

  $('schema-grid').replaceChildren();

  Object.entries(schema)

    .filter(([name]) => name.includes(query))

    .forEach(([name, metadata]) => {

      const card = node('article', '', 'schema-card');

      card.append(
        node('h4', name.toUpperCase())
      );

      const list = node('ul');

      metadata.columns.forEach(column => {

        const item = node(

          'li',

          column.name + ' · ' + column.type + ' '

        );

        const flags = [];


        // PRIMARY KEY

        if (metadata.keys.includes(column.name)) {

          flags.push('PK');

        }


        // FOREIGN KEY

        if (

          metadata.references.some(reference =>

            reference.column
              .split(',')
              .map(value => value.trim())
              .includes(column.name)

          )

        ) {

          flags.push('FK');

        }

        if (flags.length) {

          item.append(
            node('span', flags.join(' / '))
          );

        }

        list.append(item);

      });

      card.append(list);

      metadata.references.forEach(reference => {

        card.append(

          node(

            'p',

            reference.column +
            ' → ' +
            reference.table.toUpperCase() +
            '.' +
            reference.target

          )

        );

      });

      $('schema-grid').append(card);

    });

  if (!$('schema-grid').children.length) {

    $('schema-grid').append(

      node(
        'p',
        'No tables match your search.',
        'empty'
      )

    );

  }

}

$('schema-search').oninput = renderSchema;


// RESET DEMONSTRATION

$('reset').onclick = () => {

  data = structuredClone(TOURISM_DATA.tables);

  metrics();

  chooseReport(0);

  view('reports');

  $('result-status').textContent += ' · reset complete';

};


// INITIALIZE DATABASE DASHBOARD

metrics();

chooseReport(0);