from pathlib import Path
from decimal import Decimal, InvalidOperation
import tkinter as tk
from tkinter import simpledialog, messagebox
import paramiko
import threading

# ==========================================
# TOURISM DATABASE SYSTEM - ASSIGNMENT 9
# ==========================================

SSH_HOST = "moon.cs.torontomu.ca"
SSH_USER = ""
DB_USER = ""
DB_HOST = "orsrv1.cs.torontomu.ca"
DB_PORT = "1521"
DB_SERVICE = "orcldb"

# Application colors
NAVY = "#172B45"
BLUE = "#2B648B"
BACKGROUND = "#F3F6FA"
WHITE = "#FFFFFF"
TEXT = "#25364B"
GRAY = "#64748B"
BORDER = "#DCE4EE"

# Passwords are stored in memory for this session only
ssh_password = None
oracle_password = None
ssh_client = None

# Offline Demo Mode
DEMO_MODE = False
DEMO_DATA_DIR = Path(__file__).resolve().parent / "demo_data"

# ==========================================
# LOGIN
# ==========================================

def get_passwords():
    if DEMO_MODE:
        messagebox.showwarning(
            "Demo Mode",
            "Database saving is disabled in Demo Mode."
        )
        return False

    if SSH_USER and DB_USER and ssh_password and oracle_password:
        return True

    messagebox.showwarning(
        "Not Signed In",
        "Please sign in before using the application."
    )
    return False


def sign_out():
    global ssh_password, oracle_password, ssh_client
    global SSH_USER, DB_USER, DEMO_MODE

    if ssh_client is not None:
        ssh_client.close()
        ssh_client = None

    ssh_password = None
    oracle_password = None

    SSH_USER = ""
    DB_USER = ""
    DEMO_MODE = False

    status.set("Signed out")

    root.withdraw()
    root.after(0, show_login)


# ==========================================
# SQL REPORTS
# ==========================================

def show_result(result, errors):
    for button in report_buttons:
        button.config(state="normal")

    output.config(state="normal")
    output.delete("1.0", tk.END)
    output.insert(tk.END, result)

    if errors:
        output.insert(tk.END, "\n" + errors)

    output.config(state="disabled")

    if "ORA-" in result or "SP2-" in result:
        status.set("Oracle returned an error")
        if "ORA-01017" in result:
            global oracle_password
            oracle_password = None
    elif errors:
        status.set("Check connection output")
    else:
        status.set("Report loaded successfully")


def run_report(number, report_name):

    # Display saved Oracle results without logging in
    if DEMO_MODE:
        report_title.config(text=f"{report_name} (Demo)")

        report_file = DEMO_DATA_DIR / f"report{number}.txt"

        try:
            report_data = report_file.read_text(
                encoding="utf-8-sig"
            )
        except OSError:
            report_data = (
                "Report snapshot not found.\n"
                f"Missing: report{number}.txt\n\n"
                "Please include the demo_data folder."
            )

        output.config(state="normal")
        output.delete("1.0", tk.END)

        output.insert(
            tk.END,
            "OFFLINE DEMO - EXPORTED ORACLE RESULTS\n"
            "These results are saved snapshots, not live data.\n\n"
            + report_data
        )

        output.config(state="disabled")

        status.set("Demo Mode - No database connection")
        return

    if not get_passwords():
        return

    report_title.config(text=report_name)
    status.set("Loading report...")

    for button in report_buttons:
        button.config(state="disabled")

    output.config(state="normal")
    output.delete("1.0", tk.END)
    output.insert(tk.END, "Retrieving records from Oracle...")
    output.config(state="disabled")


    def worker():
        global ssh_client

        try:
            # Reuse an existing connection when possible
            transport = (
                ssh_client.get_transport()
                if ssh_client is not None else None
            )

            if transport is None or not transport.is_active():

                if ssh_client is not None:
                    ssh_client.close()

                ssh_client = paramiko.SSHClient()
                ssh_client.load_system_host_keys()

                ssh_client.connect(
                    hostname=SSH_HOST,
                    username=SSH_USER,
                    password=ssh_password,
                    look_for_keys=False,
                    allow_agent=False,
                    timeout=30,
                    auth_timeout=30,
                    banner_timeout=30
                )

                ssh_client.get_transport().set_keepalive(30)
        	
            sql_file = Path(__file__).resolve().parent / f"query{number}.sql"
            sql_text = sql_file.read_text(encoding="utf-8-sig")

            stdin, stdout, stderr = ssh_client.exec_command(
                "sqlplus64 -s -L /nolog",
                timeout=60
            )

            

            connection = (
                "(DESCRIPTION="
                "(ADDRESS=(PROTOCOL=TCP)"
                f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
            )


            commands = (
            f'CONNECT {DB_USER}/"{oracle_password}"@{connection}\n'
            "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
            "SET TAB OFF\n"
            "ALTER SESSION SET CURRENT_SCHEMA = l2mustaf;\n"
            f"{sql_text.rstrip()}\n"
            "EXIT\n"
        )

            stdin.write(commands)
            stdin.flush()
            stdin.channel.shutdown_write()

            result = stdout.read().decode(
                "utf-8", errors="replace"
            )

            errors = stderr.read().decode(
                "utf-8", errors="replace"
            )

        except Exception as error:
            result = ""
            errors = f"{type(error).__name__}: {error}"

            # Discard failed connections
            if ssh_client is not None:
                ssh_client.close()
                ssh_client = None

        root.after(
            0,
            lambda: show_result(result, errors)
        )


    threading.Thread(
        target=worker,
        daemon=True
    ).start()


# ==========================================
# BONUS: ADD NEW TOUR FORM
# ==========================================

def sql_literal(value):
    # Escape apostrophes for Oracle SQL strings
    return "'" + value.replace("'", "''") + "'"


def open_add_tour_form():

    form = tk.Toplevel(root)
    form.title("Add New Tour")
    form.geometry("460x440")
    form.configure(bg=WHITE)
    form.transient(root)

    tk.Label(
        form,
        text="Add New Tour",
        bg=WHITE,
        fg=NAVY,
        font=("Segoe UI", 18, "bold")
    ).pack(pady=(24, 8))

    tk.Label(
        form,
        text="Enter the tour information below.",
        bg=WHITE,
        fg=GRAY,
        font=("Segoe UI", 10)
    ).pack(pady=(0, 16))

    fields = {}

    for label in ["Tour ID", "Tour Name", "Price", "Description"]:
        tk.Label(
            form,
            text=label,
            bg=WHITE,
            fg=TEXT,
            anchor="w",
            font=("Segoe UI", 10)
        ).pack(fill="x", padx=35, pady=(8, 2))

        entry = tk.Entry(
            form,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1
        )
        entry.pack(fill="x", padx=35, ipady=5)

        fields[label] = entry

    def save_tour():
        tour_id_text = fields["Tour ID"].get().strip()
        name = fields["Tour Name"].get().strip()
        price_text = fields["Price"].get().strip()
        description = fields["Description"].get().strip()

        # Validate input
        try:
            tour_id = int(tour_id_text)
            price = Decimal(price_text)
        except (ValueError, InvalidOperation):
            messagebox.showerror(
                "Invalid Input",
                "Tour ID must be a whole number and Price must be numeric.",
                parent=form
            )
            return

        if not 1 <= tour_id <= 999999:
            messagebox.showerror(
                "Invalid Tour ID",
                "Tour ID must be between 1 and 999999.",
                parent=form
            )
            return

        if not name or len(name) > 60 or len(description) > 500:
            messagebox.showerror(
                "Invalid Input",
                "Tour Name is required (maximum 60 characters). "
                "Description can contain up to 500 characters.",
                parent=form
            )
            return

        if (not price.is_finite()
                or price < 0
                or price > Decimal("999999.99")
                or price != price.quantize(Decimal("0.01"))):
            messagebox.showerror(
                "Invalid Price",
                "Enter a price from 0 to 999999.99, "
                "with at most two decimal places.",
                parent=form
            )
            return

        if any(c in name + description for c in "\r\n\x00"):
            messagebox.showerror(
                "Invalid Input",
                "Please use single-line text.",
                parent=form
            )
            return

        if not get_passwords():
            return

        description_sql = (
            sql_literal(description) if description else "NULL"
        )

        insert_sql = (
            "INSERT INTO tour (TourID, TourName, Price, Description) "
            f"VALUES ({tour_id}, {sql_literal(name)}, "
            f"{price}, {description_sql});"
        )

        save_button.config(state="disabled")
        status.set("Saving new tour to Oracle...")

        def finish(success, result):
            save_button.config(state="normal")

            if success:
                status.set("New tour saved successfully")
                messagebox.showinfo(
                    "Success",
                    f"Tour {tour_id} was added to Oracle.",
                    parent=form
                )
                form.destroy()
            else:
                status.set("Unable to save tour")
                messagebox.showerror(
                    "Oracle Error",
                    result[-1500:],
                    parent=form
                )

        def worker():
            global ssh_client

            try:
                transport = (
                    ssh_client.get_transport()
                    if ssh_client is not None else None
                )

                if transport is None or not transport.is_active():
                    if ssh_client is not None:
                        ssh_client.close()

                    ssh_client = paramiko.SSHClient()
                    ssh_client.load_system_host_keys()

                    ssh_client.connect(
                        hostname=SSH_HOST,
                        username=SSH_USER,
                        password=ssh_password,
                        look_for_keys=False,
                        allow_agent=False,
                        timeout=30
                    )

                    ssh_client.get_transport().set_keepalive(30)

                stdin, stdout, stderr = ssh_client.exec_command(
                    "sqlplus64 -s -L /nolog",
                    timeout=60
                )

                connection = (
                    "(DESCRIPTION="
                    "(ADDRESS=(PROTOCOL=TCP)"
                    f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                    f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
                )

                commands = (
                    f'CONNECT {DB_USER}/"{oracle_password}"@{connection}\n'
                    "SET DEFINE OFF\n"
                    "SET FEEDBACK ON\n"
                    "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
                    f"{insert_sql}\n"
                    "COMMIT;\n"
                    "EXIT\n"
                )

                stdin.write(commands)
                stdin.flush()
                stdin.channel.shutdown_write()

                result = stdout.read().decode(
                    "utf-8", errors="replace"
                )
                errors = stderr.read().decode(
                    "utf-8", errors="replace"
                )
                exit_code = stdout.channel.recv_exit_status()

                success = (
                    exit_code == 0
                    and "1 row created." in result.lower()
                    and "ORA-" not in result
                    and "SP2-" not in result
                )

                if errors:
                    result += "\n" + errors

            except Exception as error:
                success = False
                result = str(error)

                if ssh_client is not None:
                    ssh_client.close()
                    ssh_client = None

            root.after(
                0,
                lambda: finish(success, result)
            )

        threading.Thread(
            target=worker,
            daemon=True
        ).start()

    save_button = tk.Button(
        form,
        text="Save Tour to Oracle",
        bg=BLUE,
        fg=WHITE,
        font=("Segoe UI", 11, "bold"),
        relief="flat",
        cursor="hand2",
        command=save_tour
    )
    save_button.pack(pady=22, ipadx=20, ipady=8)

    if DEMO_MODE:
        save_button.config(
            state="disabled",
            text="Demo Mode - Saving Disabled"
        )

    form.grab_set()

# ==========================================
# BONUS: ADD CUSTOMER FORM
# ==========================================

def open_add_customer_form():

    form = tk.Toplevel(root)
    form.title("Add New Customer")
    form.geometry("480x600")
    form.configure(bg=WHITE)
    form.transient(root)

    tk.Label(
        form,
        text="Add New Customer",
        bg=WHITE,
        fg=NAVY,
        font=("Segoe UI", 18, "bold")
    ).pack(pady=(24, 8))

    tk.Label(
        form,
        text="Enter the customer's information.",
        bg=WHITE,
        fg=GRAY,
        font=("Segoe UI", 10)
    ).pack(pady=(0, 12))

    fields = {}

    labels = [
        "Person ID",
        "First Name",
        "Last Name",
        "Email",
        "Phone",
        "Loyalty Tier"
    ]

    for label in labels:
        tk.Label(
            form,
            text=label,
            bg=WHITE,
            fg=TEXT,
            anchor="w",
            font=("Segoe UI", 10)
        ).pack(fill="x", padx=35, pady=(7, 2))

        entry = tk.Entry(
            form,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1
        )
        entry.pack(fill="x", padx=35, ipady=4)

        fields[label] = entry

    def save_customer():

        values = {
            label: fields[label].get().strip()
            for label in labels
        }

        try:
            person_id = int(values["Person ID"])
            if not 1 <= person_id <= 99999999:
                raise ValueError
        except ValueError:
            messagebox.showerror(
                "Invalid ID",
                "Person ID must be a positive number of at most 8 digits.",
                parent=form
            )
            return

        first = values["First Name"]
        last = values["Last Name"]
        email = values["Email"]
        phone = values["Phone"]
        tier = values["Loyalty Tier"]

        if (not first or not last or not email
                or len(first) > 30 or len(last) > 30
                or len(email) > 60 or len(phone) > 15
                or len(tier) > 20
                or "@" not in email
                or "." not in email.split("@")[-1]):
            messagebox.showerror(
                "Invalid Input",
                "Check the required fields, email format, "
                "and maximum field lengths.",
                parent=form
            )
            return

        if any(c in "".join(values.values()) for c in "\r\n\x00"):
            messagebox.showerror(
                "Invalid Input",
                "Fields must contain single-line text only.",
                parent=form
            )
            return

        if not get_passwords():
            return

        phone_sql = sql_literal(phone) if phone else "NULL"
        tier_sql = sql_literal(tier) if tier else "NULL"

        # Insert into PERSON first, then CUSTOMER.
        # Both inserts belong to one transaction.
        statements = (
            "INSERT INTO person "
            "(PersonID, FirstName, LastName, Email, Phone) "
            f"VALUES ({person_id}, {sql_literal(first)}, "
            f"{sql_literal(last)}, {sql_literal(email)}, "
            f"{phone_sql});\n"

            "INSERT INTO customer (PersonID, LoyaltyTier) "
            f"VALUES ({person_id}, {tier_sql});\n"
        )

        save_button.config(state="disabled")
        status.set("Saving customer to Oracle...")

        def finish(success, result):
            save_button.config(state="normal")

            if success:
                status.set("Customer saved successfully")
                messagebox.showinfo(
                    "Success",
                    f"Customer {person_id} was added successfully!",
                    parent=form
                )
                form.destroy()
            else:
                status.set("Unable to save customer")
                messagebox.showerror(
                    "Oracle Error",
                    result[-1500:],
                    parent=form
                )

        def worker():
            global ssh_client

            try:
                transport = (
                    ssh_client.get_transport()
                    if ssh_client is not None else None
                )

                if transport is None or not transport.is_active():
                    if ssh_client is not None:
                        ssh_client.close()

                    ssh_client = paramiko.SSHClient()
                    ssh_client.load_system_host_keys()

                    ssh_client.connect(
                        hostname=SSH_HOST,
                        username=SSH_USER,
                        password=ssh_password,
                        look_for_keys=False,
                        allow_agent=False,
                        timeout=30
                    )

                    ssh_client.get_transport().set_keepalive(30)

                stdin, stdout, stderr = ssh_client.exec_command(
                    "cd ~/assignment9 && sqlplus64 -s /nolog",
                    timeout=60
                )

                connection = (
                    "(DESCRIPTION="
                    "(ADDRESS=(PROTOCOL=TCP)"
                    f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                    f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
                )

                commands = (
                    "WHENEVER OSERROR EXIT FAILURE ROLLBACK\n"
                    "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
                    f'CONNECT {DB_USER}/"{oracle_password}"@{connection}\n'
                    "SET DEFINE OFF\n"
                    f"{statements}"
                    "COMMIT;\n"
                    "PROMPT A9_CUSTOMER_SAVED\n"
                    "EXIT\n"
                )

                stdin.write(commands)
                stdin.flush()
                stdin.channel.shutdown_write()

                result = stdout.read().decode(
                    "utf-8", errors="replace"
                )
                errors = stderr.read().decode(
                    "utf-8", errors="replace"
                )

                exit_code = stdout.channel.recv_exit_status()

                success = (
                    exit_code == 0
                    and "A9_CUSTOMER_SAVED" in result
                    and "ORA-" not in result
                    and "SP2-" not in result
                )

                if errors:
                    result += "\n" + errors

            except Exception as error:
                success = False
                result = str(error)

                if ssh_client is not None:
                    ssh_client.close()
                    ssh_client = None

            root.after(
                0,
                lambda: finish(success, result)
            )

        threading.Thread(
            target=worker,
            daemon=True
        ).start()

    save_button = tk.Button(
        form,
        text="Save Customer to Oracle",
        bg=BLUE,
        fg=WHITE,
        font=("Segoe UI", 11, "bold"),
        relief="flat",
        cursor="hand2",
        command=save_customer
    )
    save_button.pack(pady=22, ipadx=20, ipady=8)

    if DEMO_MODE:
        save_button.config(
            state="disabled",
            text="Demo Mode - Saving Disabled"
        )

    form.grab_set()


# ==========================================
# BONUS: ADD BOOKING FORM
# ==========================================

def open_add_booking_form():

    form = tk.Toplevel(root)
    form.title("Add New Booking")
    form.geometry("480x530")
    form.configure(bg=WHITE)
    form.transient(root)

    tk.Label(
        form,
        text="Add New Booking",
        bg=WHITE,
        fg=NAVY,
        font=("Segoe UI", 18, "bold")
    ).pack(pady=(24, 8))

    tk.Label(
        form,
        text="Create a booking for an existing customer and departure.",
        bg=WHITE,
        fg=GRAY,
        font=("Segoe UI", 10)
    ).pack(pady=(0, 15))

    fields = {}

    labels = [
        "Booking ID",
        "Customer Person ID",
        "Departure ID",
        "Number of Travellers"
    ]

    for label in labels:
        tk.Label(
            form,
            text=label,
            bg=WHITE,
            fg=TEXT,
            anchor="w",
            font=("Segoe UI", 10)
        ).pack(fill="x", padx=35, pady=(8, 2))

        entry = tk.Entry(
            form,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1
        )
        entry.pack(fill="x", padx=35, ipady=5)

        fields[label] = entry

    # Status selection
    tk.Label(
        form,
        text="Booking Status",
        bg=WHITE,
        fg=TEXT,
        font=("Segoe UI", 10)
    ).pack(anchor="w", padx=35, pady=(12, 2))

    status_var = tk.StringVar(value="Pending")

    status_menu = tk.OptionMenu(
        form,
        status_var,
        "Pending",
        "Confirmed",
        "Cancelled"
    )
    status_menu.config(
        font=("Segoe UI", 10),
        bg=WHITE,
        relief="solid"
    )
    status_menu.pack(fill="x", padx=35)

    def save_booking():

        try:
            booking_id = int(fields["Booking ID"].get().strip())
            customer_id = int(fields["Customer Person ID"].get().strip())
            departure_id = int(fields["Departure ID"].get().strip())
            travellers = int(fields["Number of Travellers"].get().strip())

        except ValueError:
            messagebox.showerror(
                "Invalid Input",
                "All IDs and Number of Travellers must be whole numbers.",
                parent=form
            )
            return

        if not (
            1 <= booking_id <= 9999999999
            and 1 <= customer_id <= 99999999
            and 1 <= departure_id <= 99999999
            and 1 <= travellers <= 999
        ):
            messagebox.showerror(
                "Invalid Input",
                "Check the IDs and number of travellers.",
                parent=form
            )
            return

        booking_status = status_var.get()

        if booking_status not in ("Pending", "Confirmed", "Cancelled"):
            return

        if not get_passwords():
            return

        # BookingDate uses the database's default SYSDATE
        insert_sql = (
            "INSERT INTO booking "
            "(BookingID, CustomerPersonID, DepartureID, "
            "NumTravellers, Status) "
            f"VALUES ({booking_id}, {customer_id}, "
            f"{departure_id}, {travellers}, "
            f"'{booking_status}');"
        )

        save_button.config(state="disabled")
        status.set("Saving booking to Oracle...")

        def finish(success, result):
            if not form.winfo_exists():
                return

            save_button.config(state="normal")

            if success:
                status.set("Booking saved successfully")

                messagebox.showinfo(
                    "Success",
                    f"Booking {booking_id} was added successfully!",
                    parent=form
                )
                form.destroy()

            else:
                status.set("Unable to save booking")

                messagebox.showerror(
                    "Oracle Error",
                    result[-1500:] or "The booking could not be saved.",
                    parent=form
                )

        def worker():
            global ssh_client

            try:
                transport = (
                    ssh_client.get_transport()
                    if ssh_client is not None else None
                )

                if transport is None or not transport.is_active():

                    if ssh_client is not None:
                        ssh_client.close()

                    ssh_client = paramiko.SSHClient()
                    ssh_client.load_system_host_keys()

                    ssh_client.connect(
                        hostname=SSH_HOST,
                        username=SSH_USER,
                        password=ssh_password,
                        look_for_keys=False,
                        allow_agent=False,
                        timeout=30,
                        auth_timeout=30,
                        banner_timeout=30
                    )

                    ssh_client.get_transport().set_keepalive(30)

                stdin, stdout, stderr = ssh_client.exec_command(
                    "cd ~/assignment9 && sqlplus64 -s /nolog",
                    timeout=60
                )

                connection = (
                    "(DESCRIPTION="
                    "(ADDRESS=(PROTOCOL=TCP)"
                    f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                    f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
                )

                commands = (
                    f'CONNECT {DB_USER}/"{oracle_password}"@{connection}\n'
                    "WHENEVER OSERROR EXIT FAILURE ROLLBACK\n"
                    "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
                    "SET DEFINE OFF\n"
                    "SET FEEDBACK ON\n"
                    f"{insert_sql}\n"
                    "COMMIT;\n"
                    "PROMPT A9_BOOKING_SAVED\n"
                    "EXIT\n"
                )

                stdin.write(commands)
                stdin.flush()
                stdin.channel.shutdown_write()

                result = stdout.read().decode(
                    "utf-8", errors="replace"
                )

                errors = stderr.read().decode(
                    "utf-8", errors="replace"
                )

                exit_code = stdout.channel.recv_exit_status()

                success = (
                    exit_code == 0
                    and "A9_BOOKING_SAVED" in result
                    and "1 row created." in result.lower()
                    and "ORA-" not in result
                    and "SP2-" not in result
                )

                if errors:
                    result += "\n" + errors

            except Exception as error:
                success = False
                result = str(error)

                if ssh_client is not None:
                    ssh_client.close()
                    ssh_client = None

            root.after(
                0,
                lambda: finish(success, result)
            )

        threading.Thread(
            target=worker,
            daemon=True
        ).start()

    save_button = tk.Button(
        form,
        text="Save Booking to Oracle",
        bg=BLUE,
        fg=WHITE,
        font=("Segoe UI", 11, "bold"),
        relief="flat",
        cursor="hand2",
        command=save_booking
    )
    save_button.pack(pady=22, ipadx=20, ipady=8)

    if DEMO_MODE:
        save_button.config(
            state="disabled",
            text="Demo Mode - Saving Disabled"
        )

    form.grab_set()


# ==========================================
# BONUS: ADD PAYMENT FORM
# ==========================================

def open_add_payment_form():

    form = tk.Toplevel(root)
    form.title("Add New Payment")
    form.geometry("520x580")
    form.configure(bg=WHITE)
    form.transient(root)

    tk.Label(
        form,
        text="Add New Payment",
        bg=WHITE,
        fg=NAVY,
        font=("Segoe UI", 18, "bold")
    ).pack(pady=(22, 6))

    tk.Label(
        form,
        text="Record a payment for an existing booking.",
        bg=WHITE,
        fg=GRAY,
        font=("Segoe UI", 10)
    ).pack(pady=(0, 15))

    # Create a labelled text field
    def make_field(parent, label):
        tk.Label(
            parent,
            text=label,
            bg=WHITE,
            fg=TEXT,
            font=("Segoe UI", 10),
            anchor="w"
        ).pack(fill="x", pady=(7, 2))

        entry = tk.Entry(
            parent,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1
        )
        entry.pack(fill="x", ipady=5)
        return entry

    # --------------------------------------
    # Main payment fields
    # --------------------------------------

    main_fields = tk.Frame(form, bg=WHITE)
    main_fields.pack(fill="x", padx=35)

    payment_id_entry = make_field(
        main_fields, "Payment ID"
    )
    booking_id_entry = make_field(
        main_fields, "Booking ID"
    )
    amount_entry = make_field(
        main_fields, "Amount"
    )

    tk.Label(
        main_fields,
        text="Payment Method",
        bg=WHITE,
        fg=TEXT,
        font=("Segoe UI", 10),
        anchor="w"
    ).pack(fill="x", pady=(10, 2))

    method_var = tk.StringVar(value="Card")

    method_menu = tk.OptionMenu(
        main_fields,
        method_var,
        "Card",
        "Bank Transfer",
        "Cash"
    )

    method_menu.config(
        font=("Segoe UI", 10),
        bg=WHITE,
        relief="solid"
    )
    method_menu.pack(fill="x")

    # --------------------------------------
    # Method-specific fields
    # --------------------------------------

    details_area = tk.Frame(form, bg=WHITE)
    details_area.pack(fill="x", padx=35, pady=(8, 0))

    # Card details
    card_frame = tk.Frame(details_area, bg=WHITE)

    card_type_entry = make_field(
        card_frame, "Card Type (e.g. Visa)"
    )
    last_four_entry = make_field(
        card_frame, "Last Four Digits"
    )

    # Bank transfer details
    bank_frame = tk.Frame(details_area, bg=WHITE)

    bank_ref_entry = make_field(
        bank_frame, "Bank Reference"
    )

    # Cash details
    cash_frame = tk.Frame(details_area, bg=WHITE)

    received_by_entry = make_field(
        cash_frame, "Received By"
    )

    detail_frames = {
        "Card": card_frame,
        "Bank Transfer": bank_frame,
        "Cash": cash_frame
    }

    def update_fields(*args):
        # Show only the fields for the selected method
        for frame in detail_frames.values():
            frame.pack_forget()

        detail_frames[method_var.get()].pack(
            fill="x"
        )

    method_var.trace_add("write", update_fields)
    update_fields()

    # --------------------------------------
    # Save payment to Oracle
    # --------------------------------------

    def save_payment():

        import re

        payment_id_text = payment_id_entry.get().strip()
        booking_id_text = booking_id_entry.get().strip()
        amount_text = amount_entry.get().strip()
        method = method_var.get()

        # Validate IDs
        if not (
            re.fullmatch(r"[0-9]{1,10}", payment_id_text)
            and re.fullmatch(r"[0-9]{1,10}", booking_id_text)
        ):
            messagebox.showerror(
                "Invalid Input",
                "Payment ID and Booking ID must be positive whole numbers.",
                parent=form
            )
            return

        payment_id = int(payment_id_text)
        booking_id = int(booking_id_text)

        if payment_id == 0 or booking_id == 0:
            messagebox.showerror(
                "Invalid Input",
                "IDs must be greater than zero.",
                parent=form
            )
            return

        # Validate amount
        try:
            amount = Decimal(amount_text)
        except InvalidOperation:
            messagebox.showerror(
                "Invalid Amount",
                "Enter a valid payment amount.",
                parent=form
            )
            return

        if (
            not amount.is_finite()
            or amount <= 0
            or amount > Decimal("99999999.99")
            or amount != amount.quantize(Decimal("0.01"))
        ):
            messagebox.showerror(
                "Invalid Amount",
                "Enter an amount greater than zero with "
                "at most two decimal places.",
                parent=form
            )
            return

        amount_sql = f"{amount:.2f}"

        # Validate method-specific details
        if method == "Card":

            card_type = card_type_entry.get().strip()
            last_four = last_four_entry.get().strip()

            if (
                not card_type
                or len(card_type) > 30
                or not re.fullmatch(r"[0-9]{4}", last_four)
            ):
                messagebox.showerror(
                    "Invalid Card Details",
                    "Enter a card type (up to 30 characters) "
                    "and exactly four digits.",
                    parent=form
                )
                return

            if any(c in card_type for c in "\r\n\x00"):
                messagebox.showerror(
                    "Invalid Input",
                    "Card type must be a single line.",
                    parent=form
                )
                return

            subtype_sql = (
                "INSERT INTO card_payment "
                "(PaymentID, CardType, LastFour) "
                f"VALUES ({payment_id}, "
                f"{sql_literal(card_type)}, "
                f"{sql_literal(last_four)});"
            )

        elif method == "Bank Transfer":

            bank_ref = bank_ref_entry.get().strip()

            if (
                not bank_ref
                or len(bank_ref) > 60
                or any(c in bank_ref for c in "\r\n\x00")
            ):
                messagebox.showerror(
                    "Invalid Bank Reference",
                    "Enter a bank reference of up to 60 characters "
                    "on one line.",
                    parent=form
                )
                return

            subtype_sql = (
                "INSERT INTO bank_transfer "
                "(PaymentID, BankRef) "
                f"VALUES ({payment_id}, "
                f"{sql_literal(bank_ref)});"
            )

        elif method == "Cash":

            received_by = received_by_entry.get().strip()

            if (
                not received_by
                or len(received_by) > 60
                or any(c in received_by for c in "\r\n\x00")
            ):
                messagebox.showerror(
                    "Invalid Cash Details",
                    "Enter who received the payment "
                    "(up to 60 characters).",
                    parent=form
                )
                return

            subtype_sql = (
                "INSERT INTO cash_payment "
                "(PaymentID, ReceivedBy) "
                f"VALUES ({payment_id}, "
                f"{sql_literal(received_by)});"
            )

        else:
            messagebox.showerror(
                "Invalid Method",
                "Select a valid payment method.",
                parent=form
            )
            return

        if not get_passwords():
            return

        # Insert parent payment first
        parent_sql = (
            "INSERT INTO payment "
            "(PaymentID, BookingID, Amount, Method) "
            f"VALUES ({payment_id}, {booking_id}, "
            f"{amount_sql}, {sql_literal(method)});"
        )

        save_button.config(state="disabled")
        status.set("Saving payment to Oracle...")

        def finish(success, result):

            if not form.winfo_exists():
                return

            save_button.config(state="normal")

            if success:
                status.set("Payment saved successfully")

                messagebox.showinfo(
                    "Payment Saved",
                    f"Payment {payment_id} was saved "
                    f"using {method}.",
                    parent=form
                )
                form.destroy()

            else:
                status.set("Unable to save payment")

                messagebox.showerror(
                    "Oracle Error",
                    result[-1500:] or "Payment could not be saved.",
                    parent=form
                )

        # ----------------------------------
        # Oracle connection
        # ----------------------------------

        def worker():
            global ssh_client

            try:
                transport = (
                    ssh_client.get_transport()
                    if ssh_client is not None else None
                )

                if transport is None or not transport.is_active():

                    if ssh_client is not None:
                        ssh_client.close()

                    ssh_client = paramiko.SSHClient()
                    ssh_client.load_system_host_keys()

                    ssh_client.connect(
                        hostname=SSH_HOST,
                        username=SSH_USER,
                        password=ssh_password,
                        look_for_keys=False,
                        allow_agent=False,
                        timeout=30,
                        auth_timeout=30,
                        banner_timeout=30
                    )

                    ssh_client.get_transport().set_keepalive(30)

                stdin, stdout, stderr = ssh_client.exec_command(
                    "cd ~/assignment9 && sqlplus64 -s /nolog",
                    timeout=60
                )

                connection = (
                    "(DESCRIPTION="
                    "(ADDRESS=(PROTOCOL=TCP)"
                    f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                    f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
                )

                # Both inserts are in one transaction.
                # If either fails, roll back both.
                commands = (
                    f'CONNECT {DB_USER}/"{oracle_password}"@{connection}\n'
                    "WHENEVER OSERROR EXIT FAILURE ROLLBACK\n"
                    "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
                    "SET DEFINE OFF\n"
                    "SET FEEDBACK ON\n"
                    f"{parent_sql}\n"
                    f"{subtype_sql}\n"
                    "COMMIT;\n"
                    "PROMPT A9_PAYMENT_SAVED\n"
                    "EXIT\n"
                )

                stdin.write(commands)
                stdin.flush()
                stdin.channel.shutdown_write()

                result = stdout.read().decode(
                    "utf-8", errors="replace"
                )

                errors = stderr.read().decode(
                    "utf-8", errors="replace"
                )

                exit_code = stdout.channel.recv_exit_status()

                success = (
                    exit_code == 0
                    and "A9_PAYMENT_SAVED" in result
                    and result.lower().count("1 row created.") == 2
                    and "ORA-" not in result
                    and "SP2-" not in result
                    and not errors.strip()
                )

                if errors:
                    result += "\n" + errors

            except Exception as error:
                success = False
                result = f"{type(error).__name__}: {error}"

                if ssh_client is not None:
                    ssh_client.close()
                    ssh_client = None

            root.after(
                0,
                lambda: finish(success, result)
            )

        threading.Thread(
            target=worker,
            daemon=True
        ).start()

    save_button = tk.Button(
        form,
        text="Save Payment to Oracle",
        bg=BLUE,
        fg=WHITE,
        font=("Segoe UI", 11, "bold"),
        relief="flat",
        cursor="hand2",
        command=save_payment
    )

    save_button.pack(pady=20, ipadx=20, ipady=8)

    if DEMO_MODE:
        save_button.config(
            state="disabled",
            text="Demo Mode - Saving Disabled"
        )

    form.grab_set()


# ==========================================
# MULTI-USER LOGIN SCREEN
# ==========================================

def show_login():

    login = tk.Toplevel(root)
    login.title("Tourism System - Sign In")
    login.geometry("480x600")
    login.resizable(False, False)
    login.configure(bg=WHITE)
    login.protocol("WM_DELETE_WINDOW", root.destroy)

    # Header
    header_frame = tk.Frame(login, bg=NAVY)
    header_frame.pack(fill="x")

    tk.Label(
        header_frame,
        text="TOURISM MANAGEMENT SYSTEM",
        bg=NAVY,
        fg=WHITE,
        font=("Segoe UI", 16, "bold")
    ).pack(pady=(25, 7))

    tk.Label(
        header_frame,
        text="Sign in with your TMU and Oracle accounts",
        bg=NAVY,
        fg="#D5E2ED",
        font=("Segoe UI", 10)
    ).pack(pady=(0, 25))

    # Input fields
    fields = {}

    field_names = [
        "TMU Unix Username",
        "TMU Unix Password",
        "Oracle Username",
        "Oracle Password"
    ]

    for label in field_names:

        tk.Label(
            login,
            text=label,
            bg=WHITE,
            fg=TEXT,
            font=("Segoe UI", 10, "bold"),
            anchor="w"
        ).pack(fill="x", padx=40, pady=(12, 3))

        entry = tk.Entry(
            login,
            font=("Segoe UI", 11),
            relief="solid",
            bd=1,
            show="*" if "Password" in label else ""
        )

        entry.pack(fill="x", padx=40, ipady=7)
        fields[label] = entry

    # Prefill the Unix username when available
    fields["TMU Unix Username"].focus_set()

    login_status = tk.StringVar(value="")

    tk.Label(
        login,
        textvariable=login_status,
        bg=WHITE,
        fg=BLUE,
        font=("Segoe UI", 9)
    ).pack(pady=(12, 0))

    def sign_in():
        global SSH_USER, DB_USER
        global ssh_password, oracle_password, ssh_client

        unix_user = fields["TMU Unix Username"].get().strip()
        unix_pass = fields["TMU Unix Password"].get()
        db_user = fields["Oracle Username"].get().strip()
        db_pass = fields["Oracle Password"].get()

        import re

        if not (
            re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,31}", unix_user)
            and re.fullmatch(r"[A-Za-z][A-Za-z0-9_$#]{0,29}", db_user)
            and unix_pass
            and db_pass
        ):
            messagebox.showerror(
                "Invalid Login",
                "Enter valid usernames and both passwords.",
                parent=login
            )
            return

        if any(c in db_pass for c in '"\r\n'):
            messagebox.showerror(
                "Invalid Password",
                "This Oracle connection method does not support "
                "double quotes or newlines in passwords.",
                parent=login
            )
            return

        sign_in_button.config(state="disabled")
        login_status.set("Verifying credentials...")

        # Connect without blocking the GUI
        def worker():
            client = paramiko.SSHClient()
            client.load_system_host_keys()

            try:
                client.connect(
                    hostname=SSH_HOST,
                    username=unix_user,
                    password=unix_pass,
                    look_for_keys=False,
                    allow_agent=False,
                    timeout=30,
                    auth_timeout=30,
                    banner_timeout=30
                )

                client.get_transport().set_keepalive(30)

                # Test Oracle login using a harmless SELECT.
                connection = (
                    "(DESCRIPTION="
                    "(ADDRESS=(PROTOCOL=TCP)"
                    f"(HOST={DB_HOST})(PORT={DB_PORT}))"
                    f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
                )

                stdin, stdout, stderr = client.exec_command(
                    "sqlplus64 -s -L /nolog",
                    timeout=30
                )

                commands = (
                    "WHENEVER SQLERROR EXIT FAILURE ROLLBACK\n"
                    f'CONNECT {db_user}/"{db_pass}"@{connection}\n'
                    "SET HEADING OFF\n"
                    "SET FEEDBACK OFF\n"
                    "SELECT 'A9_LOGIN_OK' FROM dual;\n"
                    "EXIT\n"
                )

                stdin.write(commands)
                stdin.flush()
                stdin.channel.shutdown_write()

                result = stdout.read().decode(
                    "utf-8", errors="replace"
                )

                errors = stderr.read().decode(
                    "utf-8", errors="replace"
                )

                exit_code = stdout.channel.recv_exit_status()

                if (
                    exit_code != 0
                    or "A9_LOGIN_OK" not in result
                    or "ORA-" in result
                    or "SP2-" in result
                ):
                    raise ValueError(
                        "Oracle login failed. Check your Oracle "
                        "username and password."
                    )

                def login_success():
                    global SSH_USER, DB_USER
                    global ssh_password, oracle_password, ssh_client

                    SSH_USER = unix_user
                    DB_USER = db_user
                    ssh_password = unix_pass
                    oracle_password = db_pass
                    ssh_client = client

                    login.destroy()
                    root.deiconify()
                    root.lift()

                    status.set(
                        f"Signed in as {DB_USER}"
                    )
                    mode_button.config(text="Switch to Demo Version")

                root.after(0, login_success)

            except Exception as error:
                client.close()
                error_message = str(error)

                def login_failed():
                    sign_in_button.config(state="normal")
                    login_status.set("Login failed")

                    messagebox.showerror(
                        "Connection Error",
                        error_message,
                        parent=login
                    )

                root.after(0, login_failed)

        threading.Thread(
            target=worker,
            daemon=True
        ).start()

    sign_in_button = tk.Button(
        login,
        text="Sign In",
        bg=BLUE,
        fg=WHITE,
        font=("Segoe UI", 11, "bold"),
        relief="flat",
        cursor="hand2",
        command=sign_in
    )

    sign_in_button.pack(
        fill="x",
        padx=40,
        pady=(18, 10),
        ipady=10
    )


    # ======================================
    # EXPLORE DEMO - NO LOGIN REQUIRED
    # ======================================

    def enter_demo():
        global DEMO_MODE
        global SSH_USER, DB_USER
        global ssh_password, oracle_password, ssh_client

        # Demo Mode does not use an Oracle connection
        if ssh_client is not None:
            ssh_client.close()
            ssh_client = None

        SSH_USER = ""
        DB_USER = ""
        ssh_password = None
        oracle_password = None
        DEMO_MODE = True

        login.destroy()
        root.deiconify()
        root.lift()

        report_title.config(text="Welcome to Demo Mode")

        output.config(state="normal")
        output.delete("1.0", tk.END)
        output.insert(
            tk.END,
            "TOURISM MANAGEMENT SYSTEM\n\n"
            "Welcome to the offline demonstration.\n\n"
            "Select a report to view actual Oracle results "
            "saved when the demo was prepared.\n\n"
            "You can also explore all four data-entry forms.\n\n"
            "Saving is disabled in Demo Mode.\n"
            "Sign in to use the live database."
        )
        output.config(state="disabled")

        status.set("DEMO MODE - Offline database snapshots")
        mode_button.config(text="Switch to Login Version")

    demo_button = tk.Button(
        login,
        text="Explore Demo  |  No Login Required",
        bg="#E8F1F8",
        fg=NAVY,
        activebackground="#D6E6F3",
        activeforeground=NAVY,
        font=("Segoe UI", 10, "bold"),
        relief="flat",
        bd=0,
        highlightthickness=0,
        cursor="hand2",
        command=enter_demo
    )

    demo_button.pack(
        fill="x",
        padx=40,
        pady=(0, 18),
        ipady=9
    )



    # ======================================
    # EXPLORE DEMO - NO LOGIN REQUIRED
    # ======================================

    def enter_demo():
        global DEMO_MODE
        global SSH_USER, DB_USER
        global ssh_password, oracle_password, ssh_client

        # Demo Mode does not use an Oracle connection
        if ssh_client is not None:
            ssh_client.close()
            ssh_client = None

        SSH_USER = ""
        DB_USER = ""
        ssh_password = None
        oracle_password = None
        DEMO_MODE = True

        login.destroy()
        root.deiconify()
        root.lift()

        report_title.config(text="Welcome to Demo Mode")

        output.config(state="normal")
        output.delete("1.0", tk.END)
        output.insert(
            tk.END,
            "TOURISM MANAGEMENT SYSTEM\n\n"
            "Welcome to the offline demonstration.\n\n"
            "Select a report to view actual Oracle results "
            "saved when the demo was prepared.\n\n"
            "You can also explore all four data-entry forms.\n\n"
            "Saving is disabled in Demo Mode.\n"
            "Sign in to use the live database."
        )
        output.config(state="disabled")

        status.set("DEMO MODE - Offline database snapshots")

    demo_button = tk.Button(
        login,
        text="Explore Demo - No Login Required",
        bg=WHITE,
        fg=BLUE,
        font=("Segoe UI", 10, "bold"),
        relief="solid",
        cursor="hand2",
        command=enter_demo
    )

    demo_button.pack(
        fill="x",
        padx=40,
        pady=(5, 10),
        ipady=10
    )


# ==========================================
# SWITCH BETWEEN LIVE AND DEMO MODE
# ==========================================

def switch_version():
    global DEMO_MODE
    global SSH_USER, DB_USER
    global ssh_password, oracle_password, ssh_client

    # Demo Mode -> Login Screen
    if DEMO_MODE:
        sign_out()
        return

    # Live Database -> Demo Mode
    confirm = messagebox.askyesno(
        "Switch to Demo",
        "Switch to Demo Mode?\n\n"
        "Your live database session will be disconnected."
    )

    if not confirm:
        return

    # Disconnect from Oracle/SSH and clear credentials
    if ssh_client is not None:
        ssh_client.close()
        ssh_client = None

    SSH_USER = ""
    DB_USER = ""
    ssh_password = None
    oracle_password = None

    DEMO_MODE = True

    # Update dashboard
    report_title.config(
        text="Welcome to Demo Mode"
    )

    output.config(state="normal")
    output.delete("1.0", tk.END)
    output.insert(
        tk.END,
        "TOURISM MANAGEMENT SYSTEM\n\n"
        "You are now using Demo Mode.\n\n"
        "Select a report to view saved Oracle results.\n"
        "You can also explore the data-entry forms.\n\n"
        "Saving is disabled in Demo Mode.\n\n"
        "Use 'Switch to Login Version' to return "
        "to the login screen."
    )
    output.config(state="disabled")

    status.set("DEMO MODE - Offline Oracle snapshots")

    mode_button.config(
        text="Switch to Login Version"
    )


# ==========================================
# MAIN WINDOW
# ==========================================

root = tk.Tk()
root.withdraw()
root.title("Tourism Management System | CPS510")
root.geometry("1100x820")
root.minsize(850, 720)
root.configure(bg=BACKGROUND)

status = tk.StringVar(value="Ready to connect")


# ==========================================
# HEADER
# ==========================================

header = tk.Frame(root, bg=NAVY)
header.pack(fill="x")

tk.Label(
    header,
    text="TOURISM MANAGEMENT SYSTEM",
    bg=NAVY,
    fg=WHITE,
    font=("Segoe UI", 21, "bold")
).pack(anchor="w", padx=30, pady=(22, 4))

tk.Label(
    header,
    text="Oracle Database",
    bg=NAVY,
    fg="#CCD9E6",
    font=("Segoe UI", 10)
).pack(anchor="w", padx=31, pady=(0, 23))


# ==========================================
# MAIN LAYOUT
# ==========================================

main = tk.Frame(root, bg=BACKGROUND)
main.pack(fill="both", expand=True, padx=20, pady=20)


sidebar_container = tk.Frame(
    main,
    bg=WHITE,
    width=285,
    highlightbackground=BORDER,
    highlightthickness=1
)
sidebar_container.pack(
    side="left",
    fill="y",
    padx=(0, 15)
)
sidebar_container.pack_propagate(False)

sidebar_canvas = tk.Canvas(
    sidebar_container,
    bg=WHITE,
    highlightthickness=0
)

sidebar_scrollbar = tk.Scrollbar(
    sidebar_container,
    orient="vertical",
    command=sidebar_canvas.yview
)

sidebar_canvas.configure(
    yscrollcommand=sidebar_scrollbar.set
)

sidebar_scrollbar.pack(side="right", fill="y")
sidebar_canvas.pack(side="left", fill="both", expand=True)

sidebar = tk.Frame(sidebar_canvas, bg=WHITE)

sidebar_window = sidebar_canvas.create_window(
    (0, 0),
    window=sidebar,
    anchor="nw"
)

def update_sidebar_scroll(event):
    sidebar_canvas.configure(
        scrollregion=sidebar_canvas.bbox("all")
    )

def update_sidebar_width(event):
    sidebar_canvas.itemconfigure(
        sidebar_window,
        width=event.width
    )

sidebar.bind("<Configure>", update_sidebar_scroll)
sidebar_canvas.bind("<Configure>", update_sidebar_width)


tk.Label(
    sidebar,
    text="REPORTS",
    bg=WHITE,
    fg=GRAY,
    font=("Segoe UI", 10, "bold")
).pack(anchor="w", padx=18, pady=(22, 14))

report_names = [
    "Tours and Destinations",
    "Tours With More Than 4 Travellers",
    "Payment Details by Method",
    "Payments Above Average",
    "Tour Price and Guide Summary"
]

report_buttons = []

for i, name in enumerate(report_names, start=1):
    button = tk.Button(
        sidebar,
        text=name,
        bg=BACKGROUND,
        fg=TEXT,
        activebackground="#E0EDF8",
        font=("Segoe UI", 10),
        relief="flat",
        bd=0,
        cursor="hand2",
        anchor="w",
        padx=14,
        pady=7,
        wraplength=240,
        justify="left",
        command=lambda n=i, title=name: run_report(n, title)
    )
    button.pack(fill="x", padx=12, pady=2)
    report_buttons.append(button)

tk.Frame(
    sidebar,
    height=1,
    bg=BORDER
).pack(fill="x", padx=16, pady=12)

tk.Label(
    sidebar,
    text="DATA ENTRY",
    bg=WHITE,
    fg=GRAY,
    font=("Segoe UI", 10, "bold")
).pack(anchor="w", padx=18, pady=(0, 10))

tk.Button(
    sidebar,
    text="+ Add New Tour",
    bg=BLUE,
    fg=WHITE,
    font=("Segoe UI", 10, "bold"),
    relief="flat",
    cursor="hand2",
    command=open_add_tour_form
).pack(fill="x", padx=12, pady=3, ipady=6)

tk.Button(
    sidebar,
    text="+ Add New Customer",
    bg=BLUE,
    fg=WHITE,
    font=("Segoe UI", 10, "bold"),
    relief="flat",
    cursor="hand2",
    command=open_add_customer_form
).pack(fill="x", padx=12, pady=3, ipady=6)

tk.Button(
    sidebar,
    text="+ Add New Booking",
    bg=BLUE,
    fg=WHITE,
    font=("Segoe UI", 10, "bold"),
    relief="flat",
    cursor="hand2",
    command=open_add_booking_form
).pack(fill="x", padx=12, pady=3, ipady=6)

tk.Button(
    sidebar,
    text="+ Add New Payment",
    bg=BLUE,
    fg=WHITE,
    font=("Segoe UI", 10, "bold"),
    relief="flat",
    cursor="hand2",
    command=open_add_payment_form
).pack(fill="x", padx=12, pady=3, ipady=6)


# ==========================================
# SWITCH VERSION BUTTON
# ==========================================

mode_button = tk.Button(
    sidebar,
    text="Switch to Demo Version",
    bg="#E8F1F8",
    fg=NAVY,
    activebackground="#D6E6F3",
    font=("Segoe UI", 10, "bold"),
    relief="flat",
    cursor="hand2",
    command=switch_version
)

mode_button.pack(
    fill="x",
    padx=12,
    pady=(8, 12),
    ipady=8
)


# ==========================================
# RESULTS PANEL
# ==========================================

panel = tk.Frame(
    main,
    bg=WHITE,
    highlightbackground=BORDER,
    highlightthickness=1
)
panel.pack(side="left", fill="both", expand=True)

report_title = tk.Label(
    panel,
    text="Welcome to the Tourism Database",
    bg=WHITE,
    fg=NAVY,
    font=("Segoe UI", 16, "bold"),
    anchor="w"
)
report_title.pack(fill="x", padx=20, pady=(22, 6))

tk.Label(
    panel,
    text="Select a report to view live Oracle records.",
    bg=WHITE,
    fg=GRAY,
    font=("Segoe UI", 10),
    anchor="w"
).pack(fill="x", padx=20, pady=(0, 15))

result_area = tk.Frame(panel, bg=WHITE)
result_area.pack(fill="both", expand=True, padx=18, pady=(0, 18))

result_area.grid_rowconfigure(0, weight=1)
result_area.grid_columnconfigure(0, weight=1)

output = tk.Text(
    result_area,
    bg="#F8FAFC",
    fg=TEXT,
    font=("Consolas", 10),
    wrap="none",
    relief="flat",
    padx=14,
    pady=14,
    state="normal"
)

vertical_scroll = tk.Scrollbar(
    result_area,
    orient="vertical",
    command=output.yview
)

horizontal_scroll = tk.Scrollbar(
    result_area,
    orient="horizontal",
    command=output.xview
)

output.configure(
    yscrollcommand=vertical_scroll.set,
    xscrollcommand=horizontal_scroll.set
)

output.grid(row=0, column=0, sticky="nsew")
vertical_scroll.grid(row=0, column=1, sticky="ns")
horizontal_scroll.grid(row=1, column=0, sticky="ew")

output.insert(
    tk.END,
    "Welcome!\n\n"
    "Choose a report from the left menu.\n\n"
    "Your Unix and Oracle passwords will be requested "
    "on the first report only."
)
output.config(state="disabled")


# ==========================================
# FOOTER
# ==========================================

footer = tk.Frame(root, bg=BACKGROUND)
footer.pack(fill="x", padx=24, pady=(0, 12))

tk.Label(
    footer,
    textvariable=status,
    bg=BACKGROUND,
    fg=GRAY,
    font=("Segoe UI", 9)
).pack(side="left")

tk.Label(
    footer,
    text="Tourism Agency Booking System",
    bg=BACKGROUND,
    fg=GRAY,
    font=("Segoe UI", 9)
).pack(side="right")


# Start application
root.after(0, show_login)
root.mainloop()
