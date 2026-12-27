
import subprocess
import getpass

# Oracle connection settings
DB_USER = "l2mustaf"
DB_HOST = "orsrv1.cs.torontomu.ca"
DB_PORT = "1521"
DB_SERVICE = "orcldb"

# Execute SQL files through Oracle SQL*Plus
def run_sql(filename):

    # Ask for Oracle password without displaying it
    password = getpass.getpass("Enter Oracle password: ")

    # Same Oracle connection used in Assignment 5
    connection = (
        "(DESCRIPTION="
        "(ADDRESS=(PROTOCOL=TCP)"
        f"(HOST={DB_HOST})(PORT={DB_PORT}))"
        f"(CONNECT_DATA=(SERVICE_NAME={DB_SERVICE})))"
    )

    # Send the connection and SQL file to SQL*Plus
    commands = (
        f'CONNECT {DB_USER}/"{password}"@{connection}\n'
        f'@{filename}\n'
        "EXIT\n"
    )

    subprocess.run(
        ["sqlplus64", "-s", "/nolog"],
        input=commands,
        text=True
    )


# Main application menu
while True:
    print("\n====================================")
    print("       TOURISM DATABASE SYSTEM")
    print("====================================")
    print("1. Create Database")
    print("2. Populate Database")
    print("3. Tours and Destinations")
    print("4. Tours With More Than 4 Travellers")
    print("5. Payment Details by Method")
    print("6. Payments Above Average")
    print("7. Tour Price and Guide Summary")
    print("8. Exit")
    print("====================================")

    choice = input("Enter your choice: ")

    if choice == "1":
        print("WARNING: This will delete and recreate your database tables.")
        confirm = input("Type REBUILD to continue: ")

        if confirm == "REBUILD":
            run_sql("create_tables.sql")
        else:
            print("Database creation cancelled.")

    elif choice == "2":
        print("WARNING: This will insert sample records.")
        confirm = input("Type POPULATE to continue: ")

        if confirm == "POPULATE":
            run_sql("populate.sql")
        else:
            print("Database population cancelled.")

    elif choice == "3":
        run_sql("query1.sql")

    elif choice == "4":
        run_sql("query2.sql")

    elif choice == "5":
        run_sql("query3.sql")

    elif choice == "6":
        run_sql("query4.sql")

    elif choice == "7":
        run_sql("query5.sql")

    elif choice == "8":
        print("Exiting Tourism Database System...")
        break

    else:
        print("Invalid choice. Please enter 1-8.")

    input("\nPress Enter to return to the menu...")
