import calendar
import datetime
import os
from datetime import timedelta, timezone

import xlsxwriter
from dateutil import tz
from dateutil.parser import parse

from src.common import SHARE_FOLDER_EXPORT_STATIC, monitor, COMMON
from src.common.constant_export_sale_report_sunhosp import ConstantExportSaleReportSunhosp
from src.internal_module.media.media_sdk import MediaSdk

PER_PAGE = 50


class Zone(datetime.tzinfo):
    def __init__(self, offset, isdst, name):
        self.offset = offset
        self.isdst = isdst
        self.name = name

    def utcoffset(self, dt):
        return datetime.timedelta(hours=self.offset) + self.dst(dt)

    def dst(self, dt):
        return datetime.timedelta(hours=1) if self.isdst else datetime.timedelta(0)

    def tzname(self, dt):
        return self.name


UTC_ZONE = Zone(0, False, 'UTC')
GMT_7 = Zone(7, False, 'GMT+7')


def utc_to_local(utc_dt, timezone=GMT_7):
    local_dt = utc_dt.replace(tzinfo=UTC_ZONE).astimezone(tz=None)
    return local_dt.astimezone(timezone)


class TestExportScheduler:

    def owner_do(self):
        """
        Export excel danh sách Cơ hội bán theo ngày cập nhật và ngày tạo mới Cơ hội bán của merchant Sun Hospitality
        """
        time_now = datetime.datetime.utcnow()

        day_now = time_now.day

        start_time = None
        end_time = None

        if day_now == 16:
            start_time = datetime.datetime(day=1, month=time_now.month, year=time_now.year, tzinfo=tz.tzutc())
            end_time = datetime.datetime(day=15, month=time_now.month, year=time_now.year, hour=23, minute=59,
                                         tzinfo=tz.tzutc())

        elif day_now == 1:
            if time_now.month == 1:
                month_range_year_old = calendar.monthrange(time_now.year - 1, 12)
                last_day_year_old = month_range_year_old[1]
                start_time = datetime.datetime(day=1, month=12, year=time_now.year - 1, tzinfo=tz.tzutc())
                end_time = datetime.datetime(day=last_day_year_old, month=12, year=time_now.year - 1, hour=23,
                                             minute=59, tzinfo=tz.tzutc())

            else:
                month_range = calendar.monthrange(time_now.year, time_now.month - 1)
                last_day = month_range[1]
                start_time = datetime.datetime(day=1, month=time_now.month - 1, year=time_now.year, tzinfo=tz.tzutc())
                end_time = datetime.datetime(day=last_day, month=time_now.month - 1, year=time_now.year, hour=23,
                                             minute=59, tzinfo=tz.tzutc())
        if start_time and end_time:
            start_time = start_time.timestamp()
            end_time = end_time.timestamp()

            TestExportScheduler.handle_process_export(start_time, end_time)

    @staticmethod
    def handle_process_export(start_time, end_time):
        merchant_id = "4b79ad0b-7828-49cf-9900-2ae5ad360881"

        sale_process_ids = []

        time_query = 1
        deals_created = TestExportScheduler.get_deals(merchant_id, start_time, end_time,
                                                      sale_process_ids, time_query)
        url_file_created = TestExportScheduler.build_excel_file_report(merchant_id, deals_created,
                                                                       time_query, start_time, end_time)

    @staticmethod
    def get_time_query():
        time_now = datetime.datetime.now(timezone.utc)
        time_now = datetime.datetime(time_now.year, time_now.month, time_now.day, tzinfo=tz.tzutc())

        start_time = (time_now - timedelta(days=time_now.weekday()))
        end_time = (start_time + timedelta(days=6))

        start_time = (start_time.timestamp() - 604800) - 25200
        end_time = (end_time.timestamp() - 604800) + 61199
        return start_time, end_time

    @staticmethod
    def get_deals(merchant_id, start_time, end_time, sale_process_ids, time_query):
        paging = True
        results = []
        page = 1
        while paging:
            data_query = {
                "hits": {
                    "hits": [
                        {}  # data query
                    ]
                }
            }
            hits = data_query.get("hits")
            if hits.get("hits"):
                hits = hits.get("hits")
                for data in hits:
                    deal = data.get("_source")
                    results.append(TestExportScheduler.build_data_export_report(merchant_id, deal))
                page += 1
            else:
                paging = False
        return results

    @staticmethod
    @monitor.monitor_func()
    def build_sheet_export(file_path):
        wb = xlsxwriter.Workbook(file_path, {"constant_memory": True})
        sheet_1 = wb.add_worksheet("Report Sale")
        cell_format = wb.add_format()
        cell_format.set_num_format("Times New Roman")

        sheet_1.set_row(0, 40)
        map_field_column = {
            ConstantExportSaleReportSunhosp.DEAL_NAME: 0,
            ConstantExportSaleReportSunhosp.STATE_NAME: 1,
            ConstantExportSaleReportSunhosp.SALE_PROCESS_NAME: 2,
            ConstantExportSaleReportSunhosp.ASSIGNEE_NAME: 3,
            ConstantExportSaleReportSunhosp.CREATED_TIME: 4,
            ConstantExportSaleReportSunhosp.UPDATED_TIME: 5,
            ConstantExportSaleReportSunhosp.DESCRIPTION: 6,
            ConstantExportSaleReportSunhosp.CODE: 7,
            ConstantExportSaleReportSunhosp.PROFILE_NAME: 8,
            ConstantExportSaleReportSunhosp.PROFILE_PHONE_NUMBER: 9,
            ConstantExportSaleReportSunhosp.PROFILE_EMAIL: 10,
            ConstantExportSaleReportSunhosp.PROFILE_SOURCE: 11,
        }
        format_header = wb.add_format(
            {'bold': True, 'bg_color': "#DF8144", "center_across": True, "valign": "vcenter", "border": True})
        sheet_1.write(0, 0, "Tên Cơ hội bán", format_header)
        sheet_1.write(0, 1, "Trạng thái Cơ hội bán", format_header)
        sheet_1.write(0, 2, "Quy trình bán hàng", format_header)
        sheet_1.write(0, 3, "Người phụ trách", format_header)
        sheet_1.write(0, 4, "Thời gian tạo Cơ hội bán", format_header)
        sheet_1.write(0, 5, "Thời gian cập nhật Cơ hội bán(gần nhất)", format_header)
        sheet_1.write(0, 6, "Mô tả", format_header)
        sheet_1.write(0, 7, "Mã Cơ hội bán", format_header)
        sheet_1.write(0, 8, "Profile", format_header)
        sheet_1.write(0, 9, "Số điện thoại Profile", format_header)
        sheet_1.write(0, 10, "Email Profile", format_header)
        sheet_1.write(0, 11, "Nguồn ghi nhận Profile", format_header)

        return wb, sheet_1, map_field_column

    @staticmethod
    def build_excel_file_report(merchant_id, data_exports, time_query, start_time, end_time):
        # Build path to export
        start_time_str = datetime.datetime.fromtimestamp(start_time, tz=GMT_7).strftime('%Y%m%d')
        end_time_str = datetime.datetime.fromtimestamp(end_time, tz=GMT_7).strftime('%Y%m%d')
        end_point_file_name = ''
        if time_query == 1:
            end_point_file_name = "_starttime"
        elif time_query == 2:
            end_point_file_name = "_updatetime"

        file_name = "test_report_" + str(start_time_str) + "_" + str(end_time_str) + end_point_file_name + ".xlsx"

        file_path = os.path.join(SHARE_FOLDER_EXPORT_STATIC, file_name)
        row = 1
        wb, sheet, map_field_column = TestExportScheduler.build_sheet_export(file_path)
        format_row = wb.add_format({"border": True})
        for data in data_exports:
            sheet.set_row(row, 20)
            for key, value in data.items():
                column = map_field_column.get(key)
                sheet.set_column(column, column, 40)
                sheet.write(row, column, value, format_row)
            row += 1
        wb.close()
        time_expire = datetime.datetime.utcnow() + datetime.timedelta(days=30)
        time_expire = time_expire.strftime("%Y-%m-%dT%H:%M:%SZ")

        url_file = MediaSdk.upload_file_with_kafka(merchant_id=merchant_id,
                                                   filename=file_name,
                                                   filepath=file_path,
                                                   expire=time_expire)

        return url_file

    @staticmethod
    def build_data_export_report(merchant_id, deal):
        sale_process_name = 'test1'
        state_name = 'state2'

        assignee_name = "Đang trong hàng chờ"
        profile_info = {
            "profile_name": "Luong",
            "primary_phone": "039483094",
            "primary_email": "test@gmail.com",
            "source": "app",
        }

        created_time = parse(datetime.datetime.fromtimestamp(
            deal.get("created_time", 0)).strftime(
            COMMON.DATE_TIME_FORMAT))
        updated_time = parse(datetime.datetime.fromtimestamp(
            deal.get("updated_time", 0)).strftime(
            COMMON.DATE_TIME_FORMAT))

        return {
            ConstantExportSaleReportSunhosp.DEAL_NAME: deal.get("name"),
            ConstantExportSaleReportSunhosp.STATE_NAME: state_name,
            ConstantExportSaleReportSunhosp.SALE_PROCESS_NAME: sale_process_name,
            ConstantExportSaleReportSunhosp.ASSIGNEE_NAME: assignee_name,
            ConstantExportSaleReportSunhosp.CREATED_TIME: str(utc_to_local(created_time)),
            ConstantExportSaleReportSunhosp.UPDATED_TIME: str(utc_to_local(updated_time)),
            ConstantExportSaleReportSunhosp.DESCRIPTION: deal.get("description"),
            ConstantExportSaleReportSunhosp.CODE: deal.get("code"),
            ConstantExportSaleReportSunhosp.PROFILE_NAME: profile_info.get("profile_name"),
            ConstantExportSaleReportSunhosp.PROFILE_PHONE_NUMBER: profile_info.get("primary_phone"),
            ConstantExportSaleReportSunhosp.PROFILE_EMAIL: profile_info.get("primary_email"),
            ConstantExportSaleReportSunhosp.PROFILE_SOURCE: profile_info.get("source")
        }
