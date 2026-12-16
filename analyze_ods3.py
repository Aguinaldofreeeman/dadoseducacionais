from odf.opendocument import load
from odf.table import Table, TableRow, TableCell
from odf.text import P

def cell_text(cell):
    val = cell.getAttribute('value')
    if val is not None:
        return val
    texts = []
    for p in cell.getElementsByType(P):
        if p.childNodes:
            for c in p.childNodes:
                if hasattr(c, 'data'):
                    texts.append(c.data)
    if texts:
        return ''.join(texts)
    if cell.childNodes:
        return ''.join(getattr(c, 'data', '') for c in cell.childNodes)
    return ''

doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')
spreadsheet = doc.spreadsheet
tables = spreadsheet.getElementsByType(Table)
table = tables[0]  # BRASIL_E_UFs
rows = table.getElementsByType(TableRow)
print('=== Full BRASIL_E_UFs content ===')
for r, row in enumerate(rows):
    cells = row.getElementsByType(TableCell)
    vals = [cell_text(c) for c in cells]
    # also show cell style names
    styles = [c.getAttribute('stylename') for c in cells]
    print(f'Row {r}: vals={vals} styles={styles}')
