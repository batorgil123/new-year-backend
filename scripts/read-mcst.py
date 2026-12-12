"""Read the selected roster worksheet and emit the fields used by the portal."""
import json
import sys
import unicodedata
from datetime import date, datetime

from openpyxl import load_workbook


def employee_name(row):
    return " ".join(" ".join(str(value).split()) for value in row[1:3])


def name_key(row):
    name = unicodedata.normalize("NFKC", employee_name(row)).casefold()
    return "".join(character for character in name if character.isalnum())


def date_string(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if value:
        return date(*(int(part) for part in value.strip().split("-"))).isoformat()
    return None


def read_combined(workbook, sheet):
    is_em = sheet == "EM"
    detail_sheet = "EM ажилтнуудын мэдээлэл" if is_em else "TPI ажилтнуудын мэдээлэл"
    base = {}
    for row in workbook[sheet].iter_rows(min_row=3, max_col=4, values_only=True):
        number, last_name, first_name, position = row
        if type(number) is not int or not last_name or not first_name:
            continue
        key = name_key(row)
        if key in base and base[key][3] != position:
            raise ValueError(f"Conflicting position for {sheet} roster number {number}")
        base.setdefault(key, row)

    details = {}
    for row in workbook[detail_sheet].iter_rows(min_row=2, values_only=True):
        if type(row[0]) is not int or not row[1] or not row[2]:
            continue
        key = name_key(row)
        if key in details or key not in base:
            raise ValueError(f"Unmatched or duplicate {sheet} detail row {row[0]}")
        details[key] = row

    for key, row in base.items():
        detail = details.get(key)
        email = detail[7 if is_em else 6] if detail else None
        yield {
            "employeeNo": row[0],
            "name": employee_name(row),
            "email": email.strip().removesuffix("/") if email else None,
            "birthDay": date_string(detail[4]) if detail and is_em else None,
            "hiredOn": date_string(detail[6 if is_em else 5]) if detail else None,
            "department": "",
            "position": row[3].strip(),
        }


def read(path, sheet):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        if sheet in ("TPPI", "EM"):
            yield from read_combined(workbook, sheet)
            return
        rows = workbook[sheet].values
        columns = {name: index for index, name in enumerate(next(rows)) if name}
        for row in rows:
            def cell(name):
                return row[columns[name]]

            if not cell("№") and not cell("Нэр"):
                continue
            email = cell("И-мэйл хаяг")
            yield {
                "employeeNo": cell("№"),
                "name": f'{cell("Овог").strip()} {cell("Нэр").strip()}',
                "email": email.strip().removesuffix("/") if email else None,
                "birthDay": cell("Төрсөн огноо"),
                "hiredOn": cell("Ажилд орсон огноо"),
                "department": cell("Салбар нэгж").strip(),
                "position": cell("Албан тушаал").strip(),
            }
    finally:
        workbook.close()


print(json.dumps(list(read(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "MCST")), ensure_ascii=False))
