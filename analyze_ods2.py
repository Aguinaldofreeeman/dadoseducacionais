from odf.opendocument import load
from odf.table import Table, TableRow, TableCell
from odf.text import P

def cell_text(cell):
    # Try to get the value via attribute first
    val = cell.getAttribute('value')
    if val is not None:
        return val
    # Else collect text content from child P elements
    texts = []
    for p in cell.getElementsByType(P):
        if p.childNodes:
            for c in p.childNodes:
                if hasattr(c, 'data'):
                    texts.append(c.data)
    if texts:
        return ''.join(texts)
    # Fallback: direct childNodes
    if cell.childNodes:
        return ''.join(getattr(c, 'data', '') for c in cell.childNodes)
    return ''

doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')
spreadsheet = doc.spreadsheet
tables = spreadsheet.getElementsByType(Table)
print('Number of tables:', len(tables))
for i, table in enumerate(tables):
    print(f'--- Table {i}: {table.getAttribute("name")} ---')
    rows = table.getElementsByType(TableRow)
    print(f'Rows: {len(rows)}')
    for r, row in enumerate(rows[:8]):
        cells = row.getElementsByType(TableCell)
        vals = [cell_text(c) for c in cells]
        print(f'  Row {r}: {vals}')
    print()
