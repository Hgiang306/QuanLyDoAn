define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/ReimbursementSchema.json");
  var Helper = require("app/common/Helper");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "reimbursement",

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
      // self.selectize_employee();
      // self.selectize_attendance_device();
      // device_id ,log_id,employee_no,employee_phone,employee_email,employee_name,department_name, # log_type,# time_log,issue_time,note,tenant_id,
      let issue_time_el = self.$el.find("#issue_time");
      let transaction_time_el = self.$el.find("#transaction_time");
      let payment_time_el = self.$el.find("#payment_time");
      issue_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("issue_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("issue_time")) {
        issue_time_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("issue_time")) * 1000))
      } else { issue_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      transaction_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("transaction_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("transaction_time")) {
        transaction_time_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("transaction_time")) * 1000))
      } else { transaction_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      payment_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("payment_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("payment_time")) {
        payment_time_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("payment_time")) * 1000))
      } else { payment_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      self.selectize_employee();
      self.selectize_creator();
      self.selectize_report_to();
      self.selectize_department();
      self.selectize_designation();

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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "employee?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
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
              name_for_search: self.model.get("employee_name_for_search"),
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
          console.log("value, $item====================================", value, $item);
          if (initial_selectize_employee) {
            let slt_obj = self.$el.find("#employee_id")[0].selectize.options[value];
            self.model.set("employee_id", value);
            self.model.set({
              "employee_no": slt_obj.employee_no, "employee_name": slt_obj.name,
              "employee_name_for_search": self.getApp().convert_khongdau(slt_obj.name),
            });
          }
        },
        onItemRemove: function () {
          self.model.set("employee_id", null);
          self.model.set({ "employee_no": null, "employee_name": null, "employee_name_for_search": null });
        },
      });
    },

    selectize_report_to: function (input_id) {
      var self = this;
      var initial_selectize_report_to = false;
      var $select = self.$el.find("#report_to_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: 'Choose report to ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let selectize_val = self.model.get("report_to_id");
          if (!initial_selectize_report_to && !!selectize_val) {
            self.$el.find("#report_to_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("report_to_name"),
            });
            self.$el.find("#report_to_id")[0].selectize.setValue(selectize_val);
          }
          self.load_employee(query, callback);
          initial_selectize_report_to = true;
          // self.load_report_to(query, callback);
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
          console.log("value, $item====================================", value, $item);
          if (initial_selectize_report_to) {
            let slt_obj = self.$el.find("#report_to_id")[0].selectize.options[value];
            self.model.set("report_to_id", value);
            self.model.set({ "report_to_name": slt_obj.name });
          }
        },
        onItemRemove: function () {
          self.model.set("report_to_id", null);
          self.model.set({ "report_to_name": null });
        },
      });
    },

    selectize_creator: function (input_id) {
      var self = this;
      var initial_selectize_creator = false;
      var $select = self.$el.find("#creator_employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: 'Choose report to ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let selectize_val = self.model.get("creator_employee_id");
          if (!initial_selectize_creator && !!selectize_val) {
            self.$el.find("#creator_employee_id")[0].selectize.addOption({
              id: selectize_val,
              name: self.model.get("creator_name"),
              email: self.model.get("creator_email"),
            });
            self.$el.find("#creator_employee_id")[0].selectize.setValue(selectize_val);
          }
          self.load_employee(query, callback);
          initial_selectize_creator = true;
          // self.load_creator(query, callback);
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
          console.log("value, $item====================================", value, $item);
          if (initial_selectize_creator) {
            let slt_obj = self.$el.find("#creator_employee_id")[0].selectize.options[value];
            self.model.set("creator_employee_id", value);
            self.model.set({ "creator_name": slt_obj.name, "creator_email": slt_obj.email, });
          }
        },
        onItemRemove: function () {
          self.model.set("creator_employee_id", null);
          self.model.set({ "creator_name": null, "creator_email": null });
        },
      });
    },

    load_department: function (query = '', callback) {
      var self = this;
      var arr_filters = [{ 'deleted': { '$eq': false } }];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': self.getApp().convert_khongdau(query) } },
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "department?results_per_page=10"
        + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_department: function (input_id) {
      var self = this;
      var initial_selectize_department = false;
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Department").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("department_id");
          if (!!self.model.get("department_id")) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("department_name"),
              department_no: self.model.get("department_no"),
            });
            self.$el.find("#department_id")[0].selectize.setValue(select_val);
          }
          self.load_department(query, callback);
          initial_selectize_department = true;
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
          if (initial_selectize_department) {
            let slt_obj = self.$el.find("#department_id")[0].selectize.options[value];
            self.model.set("department_id", value);
            self.model.set({ "department_no": slt_obj.department_no, "department_name": slt_obj.name });
          }
        },
        onItemRemove: function () {
          self.model.set("department_id", null);
          self.model.set({ "department_no": null, "department_name": null });
        },
      });
    },
    load_designation: function (query = '', callback) {
      var self = this;
      var arr_filters = [{ 'deleted': { '$eq': false } }];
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "designation?results_per_page=10"
        + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_designation: function (input_id) {
      var self = this;
      var initial_selectize_designation = false;
      var $select = self.$el.find("#designation_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose designation ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("designation_id");
          if (!!self.model.get("designation_id")) {
            self.$el.find("#designation_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("designation_name"),
              designation_no: self.model.get("designation_no"),
            });
            self.$el.find("#designation_id")[0].selectize.setValue(select_val);
          }
          self.load_designation(query, callback);
          initial_selectize_designation = true;
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.designation_no) { text = text + item.designation_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.designation_no) { text = text + item.designation_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          if (initial_selectize_designation) {
            let slt_obj = self.$el.find("#designation_id")[0].selectize.options[value];
            self.model.set("designation_id", value);
            self.model.set({ "designation_no": slt_obj.designation_no, "designation_name": slt_obj.name });
          }
        },
        onItemRemove: function () {
          self.model.set("designation_id", null);
          self.model.set({ "designation_no": null, "designation_name": null });
        },
      });
    },

  });
});
