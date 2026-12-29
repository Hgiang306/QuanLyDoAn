define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/AttendanceLogSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "attendance_log",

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
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self
                          .getApp()
                          .getRouter()
                          .navigate(self.collectionName + "/collection");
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
        ],
      },
    ],
    render: function () {
      var self = this;
      var id = this.getApp().getRouter().getParam("id");
      if (id) {
        this.model.set("id", id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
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
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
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
      self.selectize_attendance_device();

      let log_at_el = self.$el.find("#log_at");
      log_at_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("log_at", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("log_at")) {
        log_at_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("log_at")) * 1000))
      } else { log_at_el.datepicker().data("datepicker").selectDate(new Date()) }

      self.$el.find("#log_type").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          { text: "ALL", value: null },
          { text: "IN", value: 1 },
          { text: "OUT", value: 2 }
        ],
      });
      self.$el.find("#active").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          { text: "Active", value: true },
          { text: "Lock", value: false },
        ],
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
          let select_val = self.model.get("employee_id");
          let select_obj = self.model.get("employee");
          if (!!self.model.get("employee_id")) {
            self.$el.find("#employee_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#employee_id")[0].selectize.setValue(select_val);
          }
          self.load_employee(query, callback);
          // self.load_employee(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') + '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          // let obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set("employee_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("employee_id", null);
          // self.model.set("name", null);
        },
      });
    },

    load_attendance_device: function (query = '', callback) {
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
      var url = (self.getApp().serviceURL || "") + "/api/v1/attendance_device?results_per_page=10"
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
    selectize_attendance_device: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#attendance_device_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Attendance_Device").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("attendance_device_id");
          let select_obj = self.model.get("attendance_device");
          if (!!self.model.get("attendance_device_id")) {
            self.$el.find("#attendance_device_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
            });
            self.$el.find("#attendance_device_id")[0].selectize.setValue(select_val);
          }
          self.load_attendance_device(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') + '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          // let obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set("attendance_device_id", value);
          // self.model.set("name", obj.name);
        },
        onItemRemove: function () {
          self.model.set("attendance_device_id", null);
          // self.model.set("name", null);
        },
      });
    },
  });
});
