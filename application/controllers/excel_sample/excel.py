from application.server import app

@app.route("/admin/api/v1/product_export_excel", methods=["GET"])
async def product_export_excel (request=None, **kw):
    to_excel = request.args.get("to_excel")
    if to_excel is not None:
        #to excel herere
        # pandas.DataFrame.from_records([s.to_dict() for s in signals])
        filename = 'report-{}-{}-export.xlsx'.format(data.get("company_id"),str(floor(time.time())))
        filepath = "export_excel/{}".format(filename)
        # df = pd.DataFrame.from_records(resp)
        # for item in resp:
        #     item.pop("data")
        data = resp.get("data")
        for obj in data:
            dt_object = datetime.datetime.fromtimestamp(obj.get("transaction_time"))
            obj["transaction_at"] = dt_object.strftime("%d/%m/%Y %H:%M:%S")
            obj.pop("transaction_time")
            obj.pop("doc_type")
            obj.pop("created_at")
            obj.pop("validated_at")
            obj.pop("tran_uuid")
            obj.pop("data")
            obj.pop("tran_type")

        df = pd.DataFrame(resp.get("data"))
        print(df)
        writer = pd.ExcelWriter(filepath, engine='xlsxwriter')
        df.to_excel(writer, sheet_name='Report', index=False)
        writer.save()

        return await file(filepath, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filename=filename)