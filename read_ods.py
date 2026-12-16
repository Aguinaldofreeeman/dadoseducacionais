from odf.opendocument import load
doc = load('C:/Users/Aguinaldo/Downloads/estimativa_dou_2025.ods')
tables = doc.getElementsByType('table')
print('Number of tables:', len(tables))
for i, table in enumerate(tables):
    name = table.getAttribute('name')
    vtype = table.getAttribute('office:value-type')
    rows = table.getElementsByTagName('table-row')
    print(f'Table {i}: name={name}, value_type={vtype}, rows={len(rows)}')
    if rows:
        first_row = rows[0]
        cells = first_row.getElementsByTagName('table-cell')
        print(f'  First row cells: {len(cells)}')
        for j, cell in enumerate(cells[:3]):
            text = cell.childNodes[0].data if cell.childNodes else 'empty'
            print(f'    Cell {j}: {text}')