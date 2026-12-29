define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/AttendanceSchema.json");
  let menu_template = require('text!app/menu/menu_payroll_view.html');
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  // static\app\constant\attendance_status.json
  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "attendance",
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
            return rowData?.employee?.name || "-";
          },
        },
        {
          field: "attendance_status_name", label: "Attendance Status", width: 150,
          template: function (rowData) {
            if (!!rowData && !!rowData?.attendance_status) {
              let text = "";
              if (!!rowData?.attendance_status?.code) {
                text = text + rowData?.attendance_status.code + ' - ';
              }
              if (!!rowData?.attendance_status?.name) {
                text = text + rowData?.attendance_status.name;
              }
              if (!text) { text = "-"; }
              return '<div class="text-left">' + text + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "date", width: 100, label: '<div class="text-center">Event date</div>',
          template: function (rowData) {
            if (!!rowData && !!rowData.date) {
              return '<div class="text-dark text-center">' + rowData.date + '</div>';
              // return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.date) ?? 0).format("DD/MM/YYYY HH:mm") + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "check_in", width: 100, label: `<div class="text-center">${gonrinApp().translate("Check_in")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData.check_in) {
              return '<div class="text-dark text-center">' + rowData.check_in + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "check_out", width: 100, label: `<div class="text-center">${gonrinApp().translate("Check_out")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData.check_out) {
              return '<div class="text-dark text-center">' + rowData.check_out + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "work_hours", width: 100, label: '<div class="text-center">Work hours</div>',
          template: function (rowData) {
            if (!!rowData && !!rowData.work_hours) {
              return '<div class="text-dark text-center">' + rowData.work_hours + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "active", width: 70, label: `<div class="text-center">Status</div>`,
          template: function (rowData) {
            if (!!rowData && rowData.active === true) {
              return `<div class="text-center text-success">Active</div>`;
            } else if (!!rowData && rowData.active === false) {
              return `<div class="text-center text-danger">Lock</div>`;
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

      self.register_button(self.$el);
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

      let curr_year = new Date().getFullYear();
      let curr_month = new Date().getMonth();

      self.$el.find("#from_time").datepicker().data("datepicker").selectDate(
        new Date(curr_year, curr_month, 1, 0, 0, 0, 0));
      self.$el.find("#to_time").datepicker().data("datepicker").selectDate(
        new Date(new Date(curr_year, (curr_month + 1), 1, 0, 0, 0, 0).getTime() - 1));

      self.selectize_employee();
      self.selectize_attendance_status();

      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.$el.find("#employee_id")[0].selectize.clear();
        self.$el.find("#attendance_status_id")[0].selectize.clear();

        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      self.$el.find("#nums_per_page").combobox({
        textField: "text",
        valueField: "value",
        dataSource: nums_per_page_lst,
        value: "10",
      });
      self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
        self.uiControl.pagination.page = 1;
        self.uiControl.pagination.pageSize = event.value;
        self.reloadCollection();
        self.$el.find("#grid_search input").focus().select();
      });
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

    },
    register_button: function (the_el) {
      let nav_active_id = Backbone.history.getFragment();
      the_el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
      the_el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
    },
    reloadCollection: function () {
      // handleReloadCollection
      var self = this;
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
      if (!!search_name) {
        obj["$and"].push({
          $or: [
            {
              name: {
                $likeI: self.getApp().convert_khongdau(search_name),
              },
            },
          ],
        });
      }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          // obj["$and"].push({
          //   [key]: { $eq: element },
          // });
          if (key == 'from_time') {
            obj["$and"].push({ "date_ts": { $gte: element } });
          } else if (key == 'to_time') {
            obj["$and"].push({ "date_ts": { $lte: element } });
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
      if (!!self.filterObj['employee_id']) {
        query_filter = query_filter + "&employee_id=" + self.filterObj['employee_id'];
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

    load_attendance_status: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      // if (!!object?.nam_bao_cao) {
      //     extra_params = extra_params + "&nam_chi_tieu=" + object?.nam_bao_cao;
      // }
      var url = (self.getApp().serviceURL || "") + "/api/v1/attendance_status?results_per_page=15" +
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
    selectize_attendance_status: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#attendance_status_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose attendance status..',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_attendance_status(query, callback);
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
          self.filterObj['attendance_status_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          self.filterObj['attendance_status_id'] = null;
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
