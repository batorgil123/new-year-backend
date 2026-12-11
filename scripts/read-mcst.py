"""Read only the MCST worksheet and emit the fields used by the portal."""
import json
import sys

from openpyxl import load_workbook


def read(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = workbook["MCST"].values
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


print(json.dumps(list(read(sys.argv[1])), ensure_ascii=False))
