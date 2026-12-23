from app.export.loans import to_csv
from app.loans import open_loans
from app.sftp import upload


def upload_to_county():
    upload("county/loans.csv", to_csv(open_loans(), legacy=True))
