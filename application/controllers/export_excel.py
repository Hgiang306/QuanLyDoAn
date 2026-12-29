import os
from datetime import datetime

import xlsxwriter
from gatco.response import file, json


async def category_export_excel(data, table_name, model_name, columns=[]):
    try:
        fsroot = 'export_excel'
        if not os.path.exists(fsroot):
            os.makedirs(fsroot)
        file_path = fsroot + "/category-excel" + ".xlsx"
        
        workbook = xlsxwriter.Workbook(file_path)
        
        worksheet = workbook.add_worksheet(table_name + "_category")
        worksheet.set_column('A:A', 10)
        worksheet.set_column('B:B', 30)
        worksheet.set_column('C:C', 60)
        worksheet.set_column('D:D', 25)   

        bold = workbook.add_format({'bold': True, 'valign': 'vcenter'})
        bold_border1 = workbook.add_format({'bold': True, 'border': 1, 'align': 'center', 
            'valign': 'vcenter', 'text_wrap': True})
        border1 = workbook.add_format({'border': 1})
  
        worksheet.write(1 , 0, model_name, bold)
        worksheet.write(2 , 0, 'Date:', bold)          
        header_ngayhientai = datetime.now().strftime("Date: %d - %m - %Y")
        worksheet.write(2 , 1, header_ngayhientai)    
        table_row_num = 4
        add_row = 0 

        
        worksheet.write(table_row_num + add_row , 0, "Ord", bold_border1)
        worksheet.write(table_row_num + add_row , 1, "Code", bold_border1)
        worksheet.write(table_row_num + add_row , 2, "Name", bold_border1)
        for i, col in enumerate(columns):
            worksheet.write(table_row_num + add_row , i + 3, col.get("label") if col.get("label") is not None else col.get("name"), bold_border1)

        for item_data in data:
            add_row += 1       
            worksheet.write(table_row_num + add_row , 0, add_row, border1)
            worksheet.write(table_row_num + add_row , 1, item_data.get("code", ""), border1)
            worksheet.write(table_row_num + add_row , 2, item_data.get("name", ""), border1)
            for i, col in enumerate(columns):
                
                val = item_data.get(col.get("name"), "")
                function = col.get("function")
                if function == "timestamptodatetime":
                    if val is not None:
                        val = datetime.fromtimestamp(val).strftime("%Y-%m-%d %H:%M:%S")
                    
                worksheet.write(table_row_num + add_row , i + 3, val , border1)


        workbook.close()
        filename = table_name + '_category-export-' +str(datetime.now()) + '.xlsx'
        return await file(file_path, mime_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                          filename=filename)
    except Exception as ex:
        print("Xuất Excel danh mục", ex)
        return json({"message": "Có lỗi xảy ra trong lúc tải file", "message_system": ex})
