import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    # Debug mode lets anyone who reaches an error page run code, so it is off unless .env has FLASK_DEBUG=1.
    app.run(debug=os.getenv("FLASK_DEBUG") == "1", port=5000)
