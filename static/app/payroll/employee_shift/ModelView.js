define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/EmployeeShiftSchema.json");
  var Helper = require("app/common/Helper");

  var attendance_status = require("json!app/constant/attendance_status.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "employee_shift",
    datepicker_ins: {},
    // collection_path: "payroll/attendance",

    tools: [
      {
        name: "defaultgr",
        type: "group",
        groupClass: "toolbar-group",
        buttons: [
          {
            name: "back",
            type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
            command: function () {
              var self = this;
              self.getApp().getRouter().navigate(self.collectionName + "/collection");
              // self.getApp().getRouter().navigate("payroll/attendance");
            },
          },
          {
            name: "save",
            type: "button",
            buttonClass: "btn btn-success btn-sm waves-effect waves-light",
            label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
            command: function () {
              var self = this;
              self.saveModel();
            },
            visible: function () {
              return true;
            },
          },
          {
            name: "delete",
            type: "button",
            buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
            label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
            command: function () {
              var self = this;
              gonrin.dialog.confirm(
                gonrinApp().translate("confirm_delete"),
                function (result) {
                  if (result) {
                    self.model.destroy({
                      success: function (model, response) {
                        self.getApp().notify(
                          {
                            message: "Successfully",
                          },
                          { type: "success" }
                        );
                        self.getApp().getRouter().navigate(self.collectionName + "/collection");
                        // self.getApp().getRouter().navigate(self.collection_path);
                      },
                      error: function (model, xhr, options) {
                        self.getApp().notify("Xoá dữ liệu không thành công!");
                      },
                    });
                  }
                }
              );

              return;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam("id");
            },
          },
          {
            name: "attendance_log_list_detail",
            type: "button",
            buttonClass: "btn btn-dark btn-sm waves-effect waves-light ms-5",
            label: '<i class="fas fa-solid fa-table-list"></i> ' + gonrinApp().translate("Details"),
            command: function () {
              const self = this;
              self.getApp().getRouter().navigate("attendance_log/list_detail");
              return true;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam("id");
            },
          },
        ],
      },
    ],
    initialize: function () {
      this.datepicker_ins = {};
    },
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
            self.$el.find("#latest_in_time").html(self.render_date(self.model.get("latest_in_time")));
            self.$el.find("#earliest_out_time").html(self.render_date(self.model.get("earliest_out_time")));
          },
          error: function () {
            self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
      }
    },
    saveModel: function () {
      var self = this;
      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "info" });
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
          // self.getApp().getRouter().navigate(self.collection_path);
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.message }, { type: "danger" });

          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
          }
        },
      });
    },

    registerEvents: function () {
      const self = this;
      self.selectize_employee();
      self.selectize_shift();

      // let time_log_el = self.$el.find("#time_log");
      let working_date_el = self.$el.find("#working_date");
      let check_in_el = self.$el.find("#check_in_time");
      let check_out_el = self.$el.find("#check_out_time");

      working_date_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: false,
        dateTimeSeparator: " ",
        //  timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set({ "working_date": timestamp });
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("working_date")) {
        working_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("working_date")) * 1000))
      } else { working_date_el.datepicker().data("datepicker").selectDate(new Date()) }

      check_in_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true, dateTimeSeparator: " ",
        timeFormat: "hh:ii", // timeFormat: 'hh:mm aa',
        // callback events
        onSelect: function (datetime) {
          let working_date = self.get_working_date();
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set({ "check_in_time": timestamp });

          console.log("check_in_time===================", working_date, datetime, timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });

      check_out_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left", offset: 12, timepicker: true, dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          // let working_date = self.get_working_date();
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set({ "check_out_time": timestamp });
        },
        onShow: function (event) { },
        onHide: function (event) { },
        classes: 'round-timepicker',
      });
      // let new_time = new Date();
      if (!!self.model.get("check_in_time")) {
        check_in_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("check_in_time")) * 1000))
      } else { check_in_el.datepicker().data("datepicker").selectDate(new Date()) }

      if (!!self.model.get("check_out_time")) {
        check_out_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("check_out_time")) * 1000))
      } else { check_out_el.datepicker().data("datepicker").selectDate(new Date()) }

      function update_check_in_out() {
        let working_date = new Date(parseInt(self.model.get("working_date")) * 1000);
        let check_in_time = new Date(parseInt(self.model.get("check_in_time")) * 1000);
        let check_out_time = new Date(parseInt(self.model.get("check_out_time")) * 1000);
        working_date.setHours(check_in_time.getHours(), check_in_time.getMinutes(), check_in_time.getSeconds());
        check_in_el.datepicker().data("datepicker").selectDate(working_date)
        working_date.setHours(check_out_time.getHours(), check_out_time.getMinutes(), check_out_time.getSeconds());
        check_out_el.datepicker().data("datepicker").selectDate(working_date)
      }

      working_date_el.data('datepicker').opts.onSelect = (datetime) => {
        var timestamp = Helper.stringToTimestampSecond(datetime);
        self.model.set({ "working_date": timestamp });
        update_check_in_out();
      };
      check_in_el.data('datepicker').opts.onSelect = (datetime) => {
        var timestamp = Helper.stringToTimestampSecond(datetime);
        self.model.set({ "check_in_time": timestamp });
        self.update_late_in();
      };
      check_out_el.data('datepicker').opts.onSelect = (datetime) => {
        var timestamp = Helper.stringToTimestampSecond(datetime);
        self.model.set({ "check_out_time": timestamp });
        self.update_early_out();
      }

      self.model.on("change:latest_in_time  change:earliest_out_time", function (event) {
        for (const key in event.changed) {
          if (Object.prototype.hasOwnProperty.call(event.changed, key)) {
            self.$el.find("#" + key).html(self.render_date(event.changed[key]));
          }
        }
      });
    },
    render_date: function (timestamp = null) {
      if (!timestamp) { return '' }
      return moment.unix(parseInt(timestamp)).format("DD/MM/YYYY HH:mm");
    },
    update_late_in: function () {
      const self = this;
      let shift_in = self.model.get("shift_in_time");
      let shift_in_time = new Date(parseInt(self.model.get("check_in_time")) * 1000);
      if (!!shift_in) {
        let shift_in_arr = shift_in.split(':');
        shift_in_time.setHours(parseInt(shift_in_arr[0], 0), parseInt(shift_in_arr[1], 0));
        let late_in_sec = (parseInt(self.model.get("check_in_time")) * 1000 - shift_in_time.getTime()) / 1000;
        if (late_in_sec < 0) { late_in_sec = 0 }
        self.model.set({ "late_in_sec": late_in_sec });
      }
    },
    update_early_out: function () {
      const self = this;
      let shift_out = self.model.get("shift_out_time");
      let shift_out_time = new Date(parseInt(self.model.get("check_out_time")) * 1000);
      if (!!shift_out) {
        let shift_out_arr = shift_out.split(':');
        shift_out_time.setHours(parseInt(shift_out_arr[0], 0), parseInt(shift_out_arr[1], 0));
        let early_out_sec = (shift_out_time.getTime() - parseInt(self.model.get("check_out_time")) * 1000) / 1000;
        if (early_out_sec < 0) { early_out_sec = 0 }
        self.model.set({ "early_out_sec": early_out_sec });
      }
    },
    update_latest_in_time: function (latest_in_time = null) {
      const self = this;
      if (!latest_in_time) { self.model.set("latest_in_time", null); return false; }
      let late_in_date = new Date(parseInt(self.model.get("check_in_time")) * 1000);
      let late_in_arr = latest_in_time.split(':');
      late_in_date.setHours(parseInt(late_in_arr[0], 0), parseInt(late_in_arr[1], 0));
      self.model.set({ "latest_in_time": late_in_date.getTime() / 1000 });
    },
    update_earliest_out_time: function (earliest_out_time = null) {
      const self = this;
      if (!earliest_out_time) { self.model.set("earliest_out_time", null); return false; }
      let early_out_date = new Date(parseInt(self.model.get("check_out_time")) * 1000);
      let early_out_arr = earliest_out_time.split(':');
      early_out_date.setHours(parseInt(early_out_arr[0], 0), parseInt(early_out_arr[1], 0));
      self.model.set({ "earliest_out_time": early_out_date.getTime() / 1000 });
    },
    get_working_date: function () {
      let ret_date = moment(new Date()).format('DD/MM/YYYY');
      if (!!this.model.get("working_date")) {
        moment.unix(parseInt(this.model.get("working_date")) ?? 0).format("DD/MM/YYYY");
      }
      return ret_date;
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
      var initial_selectize_employee = false;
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
          let selectize_val = self.model.get("employee_id");
          if (!initial_selectize_employee && !!selectize_val) {
            self.$el.find("#employee_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("employee_name"),
              employee_no: self.model.get("employee_no"),
            });
            self.$el.find("#employee_id")[0].selectize.setValue(selectize_val);
          }
          self.load_employee(query, callback);
          initial_selectize_employee = true;
          // self.load_employee(query, callback);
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
          let slt_obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set("employee_id", value);
          self.model.set({
            "employee_no": slt_obj.employee_no,
            "employee_name": slt_obj.name
          });
        },
        onItemRemove: function () {
          self.model.set("employee_id", null);
          self.model.set({ "employee_no": null, "employee_name": null });
        },
      });
    },

    load_shift: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'code': { '$likeI': query } },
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
      var url = (self.getApp().serviceURL || "") + "/api/v1/shift?results_per_page=10"
        + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
    selectize_shift: function (input_id) {
      var self = this;
      let initial_selectize_shift = false;
      var $select = self.$el.find("#shift_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "code"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " + gonrinApp().translate("Shift").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let selectize_val = self.model.get("shift_id");
          if (!initial_selectize_shift && !!selectize_val) {
            self.$el.find("#shift_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("shift_name"),
              code: self.model.get("shift_no"),
              in_time: self.model.get("shift_in_time"),
              out_time: self.model.get("shift_out_time"),
              unit_labor: self.model.get("unit_labor"),
            });
            self.$el.find("#shift_id")[0].selectize.setValue(selectize_val);
          }
          self.load_shift(query, callback);
          initial_selectize_shift = true;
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
          if (initial_selectize_shift) {
            let slt_obj = self.$el.find("#shift_id")[0].selectize.options[value];
            self.model.set("shift_id", value);
            self.model.set({ "shift_no": slt_obj.code, "shift_name": slt_obj.name });
            self.model.set({ "shift_in_time": slt_obj.in_time, "shift_out_time": slt_obj.out_time });
            self.model.set("unit_labor", slt_obj.unit_labor);
            self.update_latest_in_time(slt_obj.latest_in_time);
            self.update_earliest_out_time(slt_obj.earliest_out_time);
            self.update_late_in();
            self.update_early_out();
          }
        },
        onItemRemove: function () {
          self.model.set("shift_id", null);
          self.model.set({ "shift_no": null, "shift_name": null });
          self.model.set({ "shift_in_time": null, "shift_out_time": null });
          self.model.set({ "latest_in_time": null, "earliest_out_time": null });
          self.model.set("unit_labor", null);
        },
      });
    },
    load_attendance_status: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'code': { '$likeI': query } },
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
      var url = (self.getApp().serviceURL || "") + "/api/v1/attendance_status?results_per_page=10"
        + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
          let select_val = self.model.get("attendance_status_id");
          let select_obj = self.model.get("attendance_status");
          if (!!self.model.get("attendance_status_id")) {
            self.$el.find("#attendance_status_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
              code: select_obj?.code,
            });
            self.$el.find("#attendance_status_id")[0].selectize.setValue(select_val);
          }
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
          // let obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set("attendance_status_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("attendance_status_id", null);
          // self.model.set("name", null);
        },
      });
    },
  });
});

