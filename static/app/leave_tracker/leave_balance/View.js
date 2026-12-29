define(function (require) {
  "use strict";
  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');

  var template = require("text!./tpl/view.html"),
    schema = require("json!schema/LeaveBalanceSchema.json");
  var Helper = require("app/common/Helper");
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");

  let menu_template = require('text!app/menu/menu_leave_view.html');
  var MenuView = require("app/menu/MenuView");

  let no_records_found = require('text!app/common/notification_content/no_records_found.html');

  return Gonrin.View.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "leave_balance",
    // container_id: "#grid_table_container",
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      // orderBy: [{ field: "ord", direction: "asc" }],
      fields: [
        { field: "stt", width: 30, label: gonrinApp().translate("ORD"), },
        {
          field: "employee_name", label: gonrinApp().translate("Employee"), width: 150,
          template: function (rowData) {
            if (!!rowData && !!rowData?.employee) {
              let text = "";
              if (!!rowData?.employee?.employee_no) {
                text = text + rowData.employee.employee_no + ' - ';
              }
              if (!!rowData?.employee?.name) {
                text = text + rowData.employee.name;
              }
              if (!text) { text = "-"; }
              return '<div class="text-left">' + text + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        { field: "year", label: "Year", width: 80, },
        { field: "month", label: "Month", width: 80, },
        { field: "total_leave_days", label: "Total Leave", width: 80, },
        { field: "total_leave_days_from_prev_month", label: "Prev Month", width: 80, },
        { field: "number_of_leave_days", label: "Leave Days", width: 80, },
        { field: "paid_leave_days", label: "Paid Leave", width: 80, },
        { field: "annual_leave_days", label: "Annual Leave", width: 80, },
        { field: "leave_of_absence_days", label: "Absence", width: 80, },
        { field: "sick_leave_days", label: "Sick Leave", width: 80, },
        { field: "personal_leave_days", label: "Personal Leave", width: 80, },
        { field: "other_leave_days", label: "Other Leave", width: 80, },
        // {
        //   field: "basic_salary", width: 150,
        //   label: `<div class="text-center">Basic Salary</div>`,
        //   template: function (rowData) {
        //     if (!!rowData && !!rowData?.basic_salary) {
        //       return '<div class="text-right">' + gonrinApp().format_number(rowData.basic_salary) + '</div>';
        //     }
        //     return '<div class="text-center">-</div>';
        //   }
        // },
        // {
        //   field: "active", width: 70, label: `<div class="text-center">Status</div>`,
        //   template: function (rowData) {
        //     if (!!rowData && rowData.active === true) {
        //       return `<div class="text-center text-success">Active</div>`;
        //     } else if (!!rowData && rowData.active === false) {
        //       return `<div class="text-center text-danger">Lock</div>`;
        //     }
        //     return `<div class="text-center">-</div>`;
        //   },
        // },
      ],
      onRowClick: function (event) { },

      selectedTrClass: "",

      onRendered: function (event) {
        // this.getApp().hideloading();
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        let fromRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + 1
        );
        let toRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + this.collection.length
        );
        this.$el.find("#tools_grid").css({ "font-size": "13px" });
        this.$el.find("#tools_grid").addClass("text-right text-primary");
        this.$el.find("#tools_grid").html(gonrinApp().translate("Show") + " " + fromRow + "-" +
          toRow + "/" + totalRows + " " + gonrinApp().translate("record"));
      },
    },
    initialize: function () {
      this.getApp().showloading();
      this.query = {};
      this.handleReloadCollection = Date.now();
      this.filterObj = {};
    },
    render: function () {
      let self = this;
      self.$el.find("#menu-container").html(menu_template);
      self.registerEvents();
      self.$el.find("#grid_table_container").html($(no_records_found).html(
        self.getApp().translate("no_records_found")));
      // self.fetch_data();
      // return this;
    },
    registerEvents: function () {
      var self = this;

      self.$el.find("#btn_export_excel").unbind("click").bind("click", function () {
        self.fetch_data(1, 10000, '', true);
      });

      self.$el.find("#btn_refresh").unbind("click").bind("click", function (event) {
        self.reloadCollection();
      });

      self.$el.find("#btn_filter").unbind("click").bind("click", function (event) {
        self.reloadCollection();
      });

      self.$el.find("#btn_clear_filter").unbind("click").bind("click", function (event) {
        self.$el.find("#employee_id")[0].selectize.clear();
        self.$el.find("#year").val(new Date().getFullYear());
        // self.$el.find("#grid_search").val('');
        // self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      self.$el.find("#year").val(new Date().getFullYear());
      self.selectize_employee();

      self.register_custom_events();
      self.register_additional_events();

      self.getApp().hideloading();
      new MenuView().register_button(self.$el);
      // self.getApp().multi_language(self.$el);
    },
    register_first_events: function () {
      // var self = this;
      // self.handleReloadCollection = Date.now();
      // self.filterObj = {};
    },
    register_custom_events: function () {
      var self = this;
    },
    register_additional_events: function () {
      var self = this;
    },
    export_excel: function (datas_source = null) {
      var self = this;
      if (!datas_source) { return false; }
      let fields = [
        { field: "stt", label: "STT", width: 5 },
        { field: "gr_id", label: "Mã", width: 15 },
        { field: "financial_paper_id", label: "Tham chiếu", width: 15, },
        { field: "supplier_id", label: "Mã NCC", width: 15, },
        { field: "supplier_name", label: "Tên NCC", width: 40, },
        { field: "gr_date", label: "Ngày nhập", width: 15, },
        { field: "from_warehouse_name", label: "Từ kho", width: 20, },
        { field: "to_warehouse_name", label: "Đến kho", width: 20, },
        // { field: "sub_total", label: "Tổng", width: 15, }
      ];
      // var title = "good-receipt-purchase-" + Date.now();
      let title = self.collectionName.replaceAll("/", "-");
      title = title ? title : "summary-detail";
      title = title + "-" + Date.now();

      var report = gonrin.spreadsheet({
        name: title,
        fields: fields,
        // dataSource: datas_source,
        dataSource: self.format_excel_data(datas_source),
        excel: {
          file_name: title + ".xlsx"
        }
      });
      report.save_excel();

    },
    format_excel_data: function (datas_source = null) {
      var self = this;
      if (!datas_source) { return []; }
      let resp = [];
      let start_index = 0;
      for (let i = 0; i < datas_source.length; i++) {
        start_index++;
        let obj = { "stt": start_index };
        obj["gr_id"] = datas_source[i].gr_id;
        obj["financial_paper_id"] = '';
        if (!!datas_source[i]?.referer_info && Array.isArray(datas_source[i].referer_info)
          && datas_source[i]?.referer_info.length > 0) {
          for (let j = 0; j < datas_source[i]?.referer_info.length; j++) {
            const element = datas_source[i]?.referer_info[j];
            obj["financial_paper_id"] += datas_source[i]?.referer_info[j].financial_paper_id + ",";
          }
        }
        if (!!obj["financial_paper_id"]) {
          obj["financial_paper_id"] = obj["financial_paper_id"].slice(0, -1);
        }

        obj["supplier_id"] = '';
        if (!!datas_source[i].supplier && !!datas_source[i].supplier?.supplier_id) {
          obj["supplier_id"] = datas_source[i].supplier.supplier_id;
        }
        obj["supplier_name"] = '';
        if (!!datas_source[i].supplier && !!datas_source[i].supplier?.supplier_name) {
          obj["supplier_name"] = datas_source[i].supplier.supplier_name;
        }
        obj["gr_date"] = '';
        if (!!datas_source[i].gr_date) {
          obj["gr_date"] = moment.unix(parseInt(datas_source[i].gr_date)).format("DD/MM/YYYY HH:mm");
        }

        obj["from_warehouse_name"] = '';
        // if (!!datas_source[i].from_warehouse && !!datas_source[i].from_warehouse?.warehouse_id) {
        //     obj["from_warehouse_name"] = datas_source[i].from_warehouse.warehouse_id;
        // }
        if (!!datas_source[i].from_warehouse && !!datas_source[i].from_warehouse?.warehouse_name) {
          obj["from_warehouse_name"] = datas_source[i].from_warehouse.warehouse_name;
        }

        obj["to_warehouse_name"] = '';
        if (!!datas_source[i].to_warehouse && !!datas_source[i].to_warehouse?.warehouse_name) {
          obj["to_warehouse_name"] = datas_source[i].to_warehouse.warehouse_name;
        }
        // obj["created_at"] = '';
        // if (!!datas_source[i].created_at) {
        //     obj["created_at"] = moment.unix(parseInt(datas_source[i].created_at)).format("DD/MM/YYYY HH:mm");
        // }
        // obj["sub_total"] = datas_source[i].sub_total;

        resp.push(obj);
      }
      return resp;
    },
    fetch_data: function (page = 1, pageSize = 10, query = '', export_excel = false) {
      var self = this;
      let extra_params = self.get_filter_params();
      var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
        "?page=" + page + "&results_per_page=" + pageSize + extra_params;
      $.ajax({
        url: ajax_url,
        type: "GET",
        dataType: "json",
        beforeSend: function () { self.getApp().showloading(); },
        complete: function () { self.getApp().hideloading(); },
        success: function (response) {
          if (export_excel) { self.export_excel(response.objects); return false; }
          let totalRows = TemplateHelper.numberFormat(response?.num_results || 0);
          let fromRow = TemplateHelper.numberFormat(
            (response.page - 1) * pageSize + 1
          );
          let toRow = TemplateHelper.numberFormat(
            (response.page - 1) * pageSize + response.objects.length
          );
          self.$el.find("#record_nums").css({ "font-size": "13px" });
          self.$el.find("#record_nums").addClass("text-right text-primary");
          self.$el.find("#record_nums").html("Hiển thị " + fromRow + "-" + toRow + "/" + totalRows + " bản ghi");

          // let grid_data = self.getApp().arr_add_stt(response.objects, response.page, pageSize);
          self.$el.find("#grid_table_container").grid({
            paginationMode: "server",
            refresh: true,
            context: self,
            pagination: {
              page: response.page,
              pageSize: pageSize,
              totalPages: response.total_pages,
            },
            primaryField: "id",
            language: self.getApp().lang,
            dataSource: response.objects,
            // dataSource: grid_data,
            fields: self.uiControl.fields,
            onRowClick: self.uiControl.onRowClick,
            onChangePage: function (event) {
              var newPage = event.page;
              self.page = event.page;
              self.fetch_data(newPage);
            },
            selectedTrClass: "",
          });
        },
        error: function (XMLHttpRequest, textStatus, errorThrown) {
          console.log("Fetch data error");
        }
      });
    },

    reloadCollection: function () {
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.fetch_data();
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { $and: [] };
      // var search_name = self.$el.find("#grid_search").val().trim();
      // if (!!search_name) {
      //   obj["$and"].push({
      //     $or: [
      //       {
      //         name: {
      //           $likeI: self.getApp().convert_khongdau(search_name),
      //         },
      //       },
      //     ],
      //   });
      // }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          obj["$and"].push({
            [key]: { $eq: element },
          });
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
    get_filter_params: function () {
      var self = this;
      var extra_params = '';
      // if (self.$el.find("#grid_search").length) {
      //   extra_params = extra_params + "&search=" + self.$el.find("#grid_search").val().trim();
      // }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          extra_params = extra_params + "&" + key + "=" + self.filterObj[key];
          console.log("get_filter_params=======================================", key, self.filterObj[key]);
        }
      }
      return extra_params;
    },
    delete_row: function (model_id = null) {
      var self = this;
      if (!model_id) { return false; }
      let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                <div style="text-align: center; font-size: 1.5rem;">
                  <div class="mt-2">Are you sure you want to delete?</div>
                </div>
            </div>`;
      gonrin.dialog.confirm(message_, function (result) {
        if (result) {
          let path = (self.getApp().serviceIvtURL || "") + self.urlPrefix +
            self.path_collection_name + '/' + model_id;
          $.ajax({
            url: path,
            type: 'DELETE',
            headers: {
              'content-type': 'application/json'
            },
            dataType: 'json',
            success: function (response) {
              self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
              self.getApp().getRouter().refresh();
            },
            error: function (request, textStatus, errorThrown) {
              try {
                self.getApp().notify($.parseJSON(request.responseJSON).error_message);
              } catch (err) {
                self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
              }
            }
          });
        }
      });
      if (window.matchMedia('(max-width: 576px)').matches) {
        $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
      } else {
        $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
      }
    },
    load_employee: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'employee_no': { '$likeI': query } },
            { 'email': { '$likeI': query } },
            { 'nick_name': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          // console.log("response_user_compact================", response);
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_employee: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Employee").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_employee(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          self.filterObj['employee_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          self.filterObj['employee_id'] = null;
          self.reloadCollection();
        }
      });
    },
  });
});