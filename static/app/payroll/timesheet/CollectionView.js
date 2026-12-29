define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/TimesheetSchema.json");
  let menu_template = require('text!app/menu/menu_payroll_view.html');
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  // static\app\constant\attendance_status.json
  var approve_status_arr = require('json!constant/approve_status.json');
  approve_status_arr = approve_status_arr.map(as_obj => ({
    ...as_obj, ...{ "text": gonrinApp().translate(as_obj.text) }
  }));

  var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  var MenuView = require("app/menu/MenuView");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "timesheet",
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
          field: "department_no", width: 150, label: `<div class="text-left">${gonrinApp().translate("Department")}</div>`,
          template: function (rowData) {
            let text = "";
            if (!!rowData?.department_no) {
              text = text + rowData.department_no + ' - ';
            }
            if (!!rowData?.department_name) {
              text = text + rowData.department_name;
            }
            if (!text) { text = "-"; }
            return '<div class="text-left">' + text + '</div>';
          }
        },
        {
          field: "employee_no", width: 150, label: gonrinApp().translate("Employee"),
          template: function (rowData) {
            let text = "";
            if (!!rowData?.employee_no) {
              text = text + rowData?.employee_no + ' - ';
            }
            if (!!rowData?.employee_name) {
              text = text + rowData.employee_name;
            }
            if (!text) { text = "-"; }
            return '<div class="text-left">' + text + '</div>';
          }
        },
        {
          field: "sheet_year", width: 50,
          label: `<div class="text-center">${gonrinApp().translate("Year")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.sheet_year) {
              return '<div class="text-center">' + rowData.sheet_year + '</div>';
            }
            return '<div class="text-left">-</div>';
          },
        },
        {
          field: "sheet_month", width: 50,
          label: `<div class="text-center">${gonrinApp().translate("Month")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.sheet_month) {
              return '<div class="text-center">' + rowData.sheet_month + '</div>';
            }
            return '<div class="text-left">-</div>';
          },
        },
        {
          field: "workdays", width: 100,
          label: `<div class="text-center">${gonrinApp().translate("Workdays")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData.workdays) {
              return '<div class="text-dark text-center">' + gonrinApp().format_number(rowData.workdays) + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "total_workdays", width: 100, label: `<div class="text-center">${gonrinApp().translate("Total_Workdays")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData.total_workdays) {
              return '<div class="text-dark text-center">' + gonrinApp().format_number(rowData.total_workdays) + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "status", width: 60,
          label: `<div class="text-center">${gonrinApp().translate("Approve")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.status) {
              let status_text = '';
              for (let index = 0; index < approve_status_arr.length; index++) {
                if (approve_status_arr[index].value == rowData.status) { status_text = approve_status_arr[index].text; }
              }
              return `<div class="text-center text-success">${status_text}</div>`;
            }
            return `<div class="text-center">-</div>`;
          },
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = this.collectionName + "/model?id=" + event.rowId;
          this.getApp().getRouter().navigate(path);
        }
      },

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
      this.uiControl.extra_params = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      self.filterObj = {};
      self.$el.find("#menu-container").html(menu_template);
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");

      this.registerEvents();

      self.uiControl.filters = self.getFilterObj();
      self.applyBindings();
      return this;
    },
    registerEvents: function () {
      var self = this;

      // self.register_button(self.$el);
      // self.getApp().register_button(self.$el);
      new MenuView().register_button(self.$el);
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ placeholder: self.getApp().translate("Enter_search_content") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;

      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(setTimeout(function () { self.reloadCollection(); }, 600));
          stored_val = $textEl.val();
        }
      });
      $textEl.unbind("keypress").bind("keypress", function (event) {
        let time_outs_lenght = time_outs.length;
        if (time_outs_lenght > 0) {
          for (let i = 0; i < time_outs_lenght; i++) {
            clearTimeout(time_outs[i]);
          }
        }
      });

      self.$el.find("#from_time").datepicker({
        classes: "",
        language: "vi",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          let timestamp = Helper.stringToTimestampSecond(datetime);
          self.filterObj['from_time'] = timestamp;
          self.reloadCollection();
          self.$el.find("#grid_search input").focus().select();
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });

      self.$el.find("#to_time").datepicker({
        classes: "",
        language: "vi",
        startDate: new Date(),
        dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        onSelect: function (datetime) {
          let timestamp = Helper.stringToTimestampSecond(datetime);
          self.filterObj['to_time'] = timestamp;
          self.reloadCollection();
          self.$el.find("#grid_search input").focus().select();
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      const day_now = new Date();
      let curr_year = day_now.getFullYear();
      let curr_month = day_now.getMonth();

      self.$el.find("#from_time").datepicker().data("datepicker").selectDate(
        new Date(curr_year, curr_month, 1, 0, 0, 0, 0));
      self.$el.find("#to_time").datepicker().data("datepicker").selectDate(
        new Date(new Date(curr_year, (curr_month + 1), 1, 0, 0, 0, 0).getTime() - 1));


      self.$el.find("#sheet_year").val(curr_year).change();
      self.$el.find('#sheet_month').combobox({
        textField: "text",
        valueField: "value",
        dataSource: month_of_year_lst
      });

      self.$el.find("#sheet_month").data("gonrin").setValue((curr_month + 1));

      self.selectize_department();
      self.selectize_employee();

      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.$el.find("#departments")[0].selectize.clear();
        self.$el.find("#employee_id")[0].selectize.clear();

        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      // self.$el.find("#active").combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: [
      //     { text: "Active", value: true },
      //     { text: "Lock", value: false },
      //   ],
      // });
      // self.$el.find("#active").on("change.gonrin", function (event) {
      //   self.filterObj['active'] = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search input").focus().select();
      // });
      // self.$el.find("#nums_per_page").combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: nums_per_page_lst,
      //   value: "10",
      // });
      // self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
      //   self.uiControl.pagination.page = 1;
      //   self.uiControl.pagination.pageSize = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search input").focus().select();
      // });
      self.$el.find('#btn_export_excel').unbind("click").bind("click", function () {
        let url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
          "?excel=true&results_per_page=10000";
        window.open(url, "_blank");
      });
      self.$el.find('#btn_import_excel').unbind("click").bind("click", function (event) {
        event.preventDefault();
        if (!self.collectionName) { return false; }
        // creating input on-the-fly
        let input_attach_file = $(document.createElement("input"));
        input_attach_file.attr("type", "file");
        // add onchange handler if you wish to get the file :)
        input_attach_file.trigger("click"); // opening dialog
        input_attach_file.on('change', function (event) {
          let selectedFile = event.target.files[0];
          let size = selectedFile.size;
          // Validate file
          let excel_type = self.collectionName.replaceAll("/", "_").replaceAll("-", "_");
          if (size <= 10000000) {
            self.upload_func(selectedFile, excel_type);
          } else {
            self.getApp().notify({ message: "The file is too large, please choose a smaller file" }, { type: "warning" });
          }
        });
        return false; // avoiding navigation
      });

      self.getApp().hideloading();

      // self.getApp().multi_language(self.$el);
    },
    register_button: function (the_el) {
      let nav_active_id = Backbone.history.getFragment();
      the_el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
      the_el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
    },
    reloadCollection: function () {
      // handleReloadCollection      
      var self = this;
      console.log("self.uiControl.extra_params========================", self.uiControl.extra_params);
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };

          self.getCollectionElement().data("gonrin").options(page_options);
          self.getCollectionElement().data("gonrin").filter(self.uiControl.filters, self.uiControl.extra_params);

          let curr_options = {
            filters: self.uiControl.filters,
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };
          let attendance_status_coll_options_stringtify = JSON.stringify(curr_options);
          storejs.set("attendance_status_COLL_OPTIONS", attendance_status_coll_options_stringtify);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { $and: [] };
      var search_name = self.$el.find("#grid_search").val().trim();
      self.uiControl.extra_params["search_name"] = self.getApp().convert_khongdau(search_name);
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          // obj["$and"].push({
          //   [key]: { $eq: element },
          // });
          if (key == 'from_time') {
            obj["$and"].push({ "start_time": { $gte: element } });
          } else if (key == 'to_time') {
            obj["$and"].push({ "start_time": { $lte: element } });
          } else {
            obj["$and"].push({ [key]: { $eq: element }, });
          }
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },

    fetchData: function () {
      var self = this;
      var query_filter = "";
      // if (!!self.filterObj['status']) {
      //   query_filter = query_filter + "&status=" + self.filterObj['status'];
      // }
      if (!!self.filterObj['attendance_status_id']) {
        query_filter = query_filter + "&attendance_status_id=" + self.filterObj['attendance_status_id'];
      }
      if (!!self.filterObj['department_id']) {
        query_filter = query_filter + "&department_id=" + self.filterObj['department_id'];
      }
      // if (!!self.filterObj['from_time']) {
      //   query_filter = query_filter + "&from_time=" + self.filterObj['from_time'];
      // }
      // if (!!self.filterObj['to_time']) {
      //   query_filter = query_filter + "&to_time=" + self.filterObj['to_time'];
      // }

      let text_search = self.$el.find("#grid_search input").val().trim();
      if (!!text_search) {
        query_filter = query_filter + "&name_for_search=" + self.getApp().convert_khongdau(text_search);
      }
      let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
        "?results_per_page=1000" + query_filter;
      $.ajax({
        // url: self.serviceURL + '/user/current_user',
        url: path,
        dataType: "json",
        success: function (data) {
          self.renderGanttChartView(data.tasks);
        },
        error: function (XMLHttpRequest, xhr, errorThrown) {
          self.getApp().notify(XMLHttpRequest.responseJSON.error_message, { type: "danger" });
        }
      });
    },

    upload_func: function (selectedFile, excel_type = null) {
      var self = this;
      // $.LoadingOverlay("show");
      if (!excel_type) { return false; }
      var url = self.getApp().serviceIvtURL + self.urlV3Prefix + "upload/import_excel/" +
        excel_type + "/0";
      var form = document.createElement('form');
      form.enctype = "multipart/form-data";
      //FormData object to store all form key/values
      var formData = new FormData(form);
      if (selectedFile) {
        var file_name = selectedFile.name;
        formData.append('file', selectedFile, file_name); //task_attachment
      }
      // formData.append("project_id", project_id);
      // formData.append("expense_claim_id", expense_claim_id);
      var request = new XMLHttpRequest();
      request.onreadystatechange = function () {
        let this_ = this;
        if (request.readyState === XMLHttpRequest.DONE) {
          self.reloadCollection();
          // let res = JSON.parse(request.responseText);
          // if (!!res) {
          //     self.getApp().notify({ message: "Import excel (" + model_path + ") successful" },
          //         { type: "success" }, 300);
          //     console.log("response_text========================================", res);
          //     self.register_attachment_events();
          // }
          // else {
          //     try {
          //         self.getApp().notify({ message: "ERROR:" + (res.error_message ?? '') }, { type: "danger" }, 300);
          //     } catch (err) {
          //         self.getApp().notify({ message: "UNKNOWN ERROR" }, { type: "danger" }, 300);
          //     }
          // }
        }
      };
      request.open("POST", url);
      let token = getCookie("X-USER-TOKEN");
      request.setRequestHeader("X-USER-TOKEN", token);
      // let key = 'X-USER-TOKEN';
      self.getApp().showloading();
      request.send(formData);
      request.onloadend = function () {
        self.getApp().hideloading();
        console.log("Request completed!");
      };
      // self.getApp().notify({ message: res.message }, { type: "success" }, 300);
      // self.getApp().router.refresh();
      // $.LoadingOverlay("hide");
    },
    load_department: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'department_no': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": { "$and": arr_filters },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/department?results_per_page=10" +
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
    selectize_department: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#departments").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Department").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_department(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          // self.uiControl.extra_params['department_id'] = value;
          self.filterObj['department_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          // delete self.uiControl.extra_params['department_id'];
          self.uiControl.extra_params['department_id'] = null;
          self.reloadCollection();
        }
      });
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
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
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
    checkinout_row: function (model_id = null) {
      var self = this;
      if (!model_id) { return false; } /// projects_departments
      let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                <div style="text-align: center; font-size: 1.5rem;">
                  <div class="mt-2">Are you sure you want to check-in(out)?</div>
                </div>
            </div>`;
      gonrin.dialog.confirm(message_, function (result) {
        if (result) {
          let path = (self.getApp().serviceURL || "") + self.urlPrefix + "manage_payroll/" +
            self.collectionName + "/checkinout";
          let data_post = JSON.stringify({ "model_id": model_id, "status": false });
          $.ajax({
            url: path, data: data_post, type: 'POST',
            headers: { 'content-type': 'application/json' },
            dataType: 'json',
            success: function (response) {
              self.getApp().notify({ message: self.getApp().translate("checkinout_successfully") }, { type: "danger" });
              self.getApp().getRouter().refresh();
            },
            error: function (request, textStatus, errorThrown) {
              try {
                self.getApp().notify($.parseJSON(request.responseJSON).error_message);
              } catch (err) {
                self.getApp().notify({ message: self.getApp().translate("checkinout_error") }, { type: "danger" });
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
  });
});
