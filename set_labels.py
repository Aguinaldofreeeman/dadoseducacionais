import uno, sys, time

def connect():
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext(
        "com.sun.star.bridge.UnoUrlResolver", local)
    return resolver.resolve(
        "uno:socket,host=localhost,port=2002;urp;StarOffice.ServiceManager")

def main():
    smgr = connect()
    ctx = smgr.DefaultContext
    desktop = smgr.createInstanceWithContext("com.sun.star.frame.Desktop", ctx)
    url = "file:///C:/Users/Aguinaldo/Downloads/estimativa_dou_2025_copy.ods"
    p = uno.createUnoStruct("com.sun.star.beans.PropertyValue")
    p.Name = "Hidden"; p.Value = True
    doc = desktop.loadComponentFromURL(url, "_blank", 0, (p,))
    sheets = doc.getSheets()
    sheet = sheets.getByName("BRASIL_E_UFs")
    charts = sheet.getCharts()
    names = charts.getElementNames()
    print("charts found:", list(names))
    PERCENT = 2
    for cn in names:
        chart = charts.getByName(cn)
        try:
            embed = chart.getEmbeddedObject()
        except Exception as e:
            print("no embedded object for", cn, e)
            continue
        diagram = embed.getDiagram()
        # set on diagram
        try:
            diagram.setPropertyValue("DataCaption", PERCENT)
            print("set DataCaption on diagram", cn)
        except Exception as e:
            print("diagram caption fail", e)
        # set on each series
        try:
            series = diagram.getDataSeries()
            for s in series:
                s.setPropertyValue("DataCaption", PERCENT)
            print("set DataCaption on", len(series), "series")
        except Exception as e:
            print("series caption fail", e)
        # try chart2 API label as well
        try:
            coord = diagram
            if hasattr(coord, "getDataSeries"):
                for s in coord.getDataSeries():
                    if hasattr(s, "setPropertyValue"):
                        try:
                            s.setPropertyValue("DataCaption", PERCENT)
                        except Exception:
                            pass
        except Exception:
            pass
    doc.store()
    doc.close(True)
    print("SAVED and closed")

if __name__ == "__main__":
    main()
    print("DONE")
