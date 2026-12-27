'use strict';

const $ = id => document.getElementById(id);

const files = [
  'create_tables.sql',
  'populate.sql',
  'payment_triggers.sql',
  'query1.sql',
  'query2.sql',
  'query3.sql',
  'query4.sql',
  'query5.sql',
  'menu.py',
  'Bonus/gui.py'
];

let request = 0;
let original = '';
let rows = [];
let found = [];
let current = -1;

const listing = $('file-list');

files.forEach(path => {

  const button = document.createElement('button');

  button.textContent = path;
  button.type = 'button';
  button.dataset.file = path;

  button.onclick = () => load(path);

  listing.append(button);

});


// DISPLAY SOURCE CODE

function render(text) {

  if (/^\s*(<!doctype|<html)/i.test(text)) {
    throw Error('Source not found');
  }

  original = text;

  const lines = text
    .replace(/\r\n?/g, '\n')
    .replace(/\n$/, '')
    .split('\n');

  const fragment = document.createDocumentFragment();

  rows = lines.map((line, i) => {

    const row = document.createElement('span');

    row.className = 'source-line';
    row.dataset.line = i + 1;
    row.textContent = line;

    fragment.append(row);

    return row;

  });

  $('code').replaceChildren(fragment);

  $('file-size').textContent = lines.length + ' lines';

  $('scroll').scrollTop = 0;
  $('scroll').scrollLeft = 0;

  $('find').value = '';
  $('find').disabled = false;
  $('copy').disabled = false;

  $('fallback').hidden = true;

  $('status').textContent = 'Public portfolio source edition';

  search();

}


// LOAD EACH SOURCE FILE

async function load(path) {

  const id = ++request;

  $('filename').textContent = path;

  $('download').href = path;
  $('download').download = path.split('/').pop();

  $('file-size').textContent = '';

  $('code').replaceChildren();

  $('find').disabled = true;
  $('copy').disabled = true;
  $('previous').disabled = true;
  $('next').disabled = true;

  $('matches').textContent = '';
  $('status').textContent = 'Loading source…';

  listing.querySelectorAll('button').forEach(button => {

    button.setAttribute(
      'aria-pressed',
      String(button.dataset.file === path)
    );

  });

  try {

    if (location.protocol === 'file:') {
      throw Error('Local file');
    }

    const response = await fetch(path);

    if (!response.ok) {
      throw Error('File unavailable');
    }

    const text = await response.text();

    if (id === request) {
      render(text);
    }

  } catch {

    if (id === request) {

      $('fallback').hidden = false;

      $('status').textContent =
        'Source could not load automatically.';

    }

  }

}


// SEARCH IN SOURCE CODE

function search() {

  rows.forEach(row => row.classList.remove('match'));

  found = [];
  current = -1;

  const query = $('find').value.trim().toLowerCase();

  if (query) {

    rows.forEach((row, i) => {

      if (row.textContent.toLowerCase().includes(query)) {
        found.push(i);
      }

    });

  }

  $('matches').textContent = query ? 'No matches' : '';

  $('previous').disabled = !found.length;
  $('next').disabled = !found.length;

  if (found.length) {
    move(1);
  }

}


// NAVIGATE BETWEEN SEARCH RESULTS

function move(direction) {

  if (!found.length) return;

  if (current >= 0) {
    rows[found[current]].classList.remove('match');
  }

  current =
    (current + direction + found.length) % found.length;

  const row = rows[found[current]];

  row.classList.add('match');

  $('scroll').scrollTop +=
    row.getBoundingClientRect().top -
    $('scroll').getBoundingClientRect().top -
    35;

  $('matches').textContent =
    (current + 1) + ' of ' + found.length;

}

$('find').oninput = search;

$('previous').onclick = () => move(-1);

$('next').onclick = () => move(1);


// COPY SOURCE CODE

$('copy').onclick = async () => {

  try {

    await navigator.clipboard.writeText(original);

    $('status').textContent = 'Code copied!';

  } catch {

    $('status').textContent =
      'Copy not available. Select the code or use Download.';

  }

};


// LOCAL FILE FALLBACK

$('local').onchange = async event => {

  const file = event.target.files[0];

  if (!file) return;

  request++;

  try {

    $('filename').textContent = file.name;

    render(await file.text());

  } catch {

    $('status').textContent = 'Unable to read that file.';

  }

};


// INITIALIZE SOURCE VIEWER

load(files[0]);