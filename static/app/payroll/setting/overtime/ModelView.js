define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/OvertimeSchema.json");
  var Helper = require("app/common/Helper");
  var approve_status_arr = require('json!constant/approve_status.json');
  approve_status_arr = approve_status_arr.map(as_obj => ({
    ...as_obj, ...{ "text": gonrinApp().translate(as_obj.text) }
  }));

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "overtime",
    uiControl: {
      fields: [
        {
          field: "status",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: approve_status_arr
        },
      ],
    },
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
            name: "approve",
            type: "button",
            buttonClass: "btn btn-info btn-sm waves-effect waves-light",
            label: '<i class="fas fa-check-double mr-1"></i> ' + gonrinApp().translate("Approve"),
            command: function () {
              this.post_data({ "status": "approved" });
            },
            visible: function () { return !!this.getApp().getRouter().getParam("id"); },
          },
          {
            name: "cancel",
            type: "button",
            buttonClass: "btn btn-default btn-sm waves-effect waves-light",
            label: '<i class="fas fa-recycle mr-1"></i> ' + gonrinApp().translate("Cancel"),
            command: function () {
              this.post_data({ "status": "cancel" });
            },
            visible: function () { return !!this.getApp().getRouter().getParam("id"); },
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
              return !!this.getApp().getRouter().getParam("id");
            },
          },
        ],
      },
    ],
    render: function () {
      var self = this;
      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        this.model.set("id", model_id);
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
            self.getApp().notify({ message: self.getApp().translate(xhr.responseJSON.error_code) }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
          }
        },
      });
    },

    registerEvents: function () {
      const self = this;

      let overtime_start_time_el = self.$el.find("#overtime_start_time");
      let overtime_end_time_el = self.$el.find("#overtime_end_time");
      overtime_start_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("overtime_start_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("overtime_start_time")) {
        overtime_start_time_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("overtime_start_time")) * 1000))
      } else { overtime_start_time_el.datepicker().data("datepicker").selectDate(new Date()) }
      overtime_end_time_el.datepicker({
        classes: "", language: "vi",
        startDate: new Date(), dateFormat: "dd/mm/yyyy",
        position: "top left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("overtime_end_time", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("overtime_end_time")) {
        overtime_end_time_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("overtime_end_time")) * 1000))
      } else { overtime_end_time_el.datepicker().data("datepicker").selectDate(new Date()) }

      self.selectize_department();
      self.selectize_shift();
      self.selectize_overtime_type();
      self.selectize_employee();
      self.selectize_creator();
      self.selectize_report_to();

    },
    post_data: function (data_post = null) {
      const self = this;
      if (!data_post) { return false; }
      let model_id = self.getApp().getRouter().getParam("id");
      if (!model_id) { return false; }
      let ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName + "/" + model_id;
      let ajax_type = "PUT";

      $.ajax({
        url: ajax_url, type: ajax_type,
        data: JSON.stringify(data_post),
        headers: { 'content-type': 'application/json' },
        dataType: 'json',
        beforeSend: function () {
          self.getApp().showloading();
        },
        complete: function () {
          self.getApp().hideloading();
        },
        success: function (response) {
          self.getApp().router.refresh();
        },
        error: function (xhr, textStatus, errorThrown) {
          try {
            // self.getApp().notify($.parseJSON(request.responseJSON).error_message);        
            self.getApp().notify({ message: self.getApp().translate(xhr.responseJSON.error_code) }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: 'Có lỗi xảy ra lưu, vui lòng thử lại sau' }, { type: "danger" });
          }
        }
      });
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
            { 'department_no': { '$likeI': query } },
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
      var url = (self.getApp().serviceURL || "") + "/api/v1/department?results_per_page=10"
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
    selectize_department: function (input_id) {
      var self = this;
      let initial_selectize_department = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Department").toLowerCase() + ' ...';
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          if (!initial_selectize_department && !!self.model.get("department_id")) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: self.model.get("department_id"),
              name: self.model.get("department_name"),
              department_no: self.model.get("department_no"),
            });
            self.$el.find("#department_id")[0].selectize.setValue(self.model.get("department_id"));
          }
          self.load_department(query, callback);
          initial_selectize_department = true;
        },
        onItemAdd: function (value, $item) {
          if (!initial_selectize_department) { return false; }
          let slt_obj = self.$el.find("#department_id")[0].selectize.options[value];
          self.model.set("department_id", value);
          self.model.set({ "department_no": slt_obj.department_no, "department_name": slt_obj.name });
        },
        onItemRemove: function () {
          self.model.set("department_id", null);
          self.model.set({ "department_no": null, "department_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1 item_option_selectize">' + text + '</span></div>';
          }
        },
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
          let select_val = self.model.get("employee_id");
          if (!initial_selectize_employee && !!select_val) {
            self.$el.find("#employee_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("employee_name"),
              employee_no: self.model.get("employee_no"),
            });
            self.$el.find("#employee_id")[0].selectize.setValue(select_val);
          }
          self.load_employee(query, callback);
          initial_selectize_employee = true;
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
          if (!initial_selectize_employee) { return false; }
          let slt_obj = self.$el.find("#employee_id")[0].selectize.options[value];
          self.model.set("employee_id", value);
          self.model.set({ "employee_no": slt_obj.employee_no, "employee_name": slt_obj.name });
          // self.model.set({ "department_id": slt_obj.department_id, 
          //   "department_no": slt_obj?.department?.department_no,"department_name": slt_obj?.department?.name });

          if (!!slt_obj?.department) { self.$el.find('#department_id')[0].selectize.clear(); }
          self.$el.find("#department_id")[0].selectize.addOption({
            id: slt_obj?.department?.id,
            name: slt_obj?.department?.name,
            department_no: slt_obj?.department?.department_no,
            name_for_search: slt_obj?.department?.name,
          });
          self.$el.find("#department_id")[0].selectize.setValue(slt_obj?.department?.id);
          self.get_details({ "employee_id": value, "department_id": slt_obj.department_id })
          console.log("slt_obj===========================================", slt_obj);
        },
        onItemRemove: function () {
          self.model.set("employee_id", null);
          self.model.set({ "employee_no": null, "employee_name": null });
          // self.model.set({ "department_id": null, "department_no": null, "department_name": null });
          if (initial_selectize_employee) { self.details_data = []; self.render_details(); }
        },
      });
    },
    selectize_creator: function (input_id) {
      const self = this;
      let initial_selectize_creator = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Creator").toLowerCase() + ' ...';
      var $select = self.$el.find("#creator_employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true, load: function (query, callback) {
          if (!initial_selectize_creator && !!self.model.get("creator_employee_id")) {
            self.$el.find("#creator_employee_id")[0].selectize.addOption({
              id: self.model.get("creator_employee_id"),
              name: self.model.get("creator_name"),
              employee_no: self.model.get("creator_no"),
              email: self.model.get("creator_email"),
            });
            self.$el.find("#creator_employee_id")[0].selectize.setValue(self.model.get("creator_employee_id"));
          }
          self.load_employee(query, callback);
          initial_selectize_creator = true;
        },
        onItemAdd: function (value, $item) {
          if (!initial_selectize_creator) { return false; }
          let slt_obj = self.$el.find("#creator_employee_id")[0].selectize.options[value];
          self.model.set("creator_employee_id", value);
          self.model.set({
            "creator_no": slt_obj.creator_no,
            "creator_name": slt_obj.name, "creator_email": slt_obj.email
          });
        },
        onItemRemove: function () {
          self.model.set("creator_employee_id", null);
          self.model.set({ "creator_no": null, "creator_name": null, creator_email: null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1 item_option_selectize">' + text + '</span></div>';
          }
        },
      });
    },
    selectize_report_to: function (input_id) {
      const self = this;
      let initial_selectize_report_to = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Report_to").toLowerCase() + ' ...';
      var $select = self.$el.find("#report_to_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true, load: function (query, callback) {
          if (!initial_selectize_report_to && !!self.model.get("report_to_id")) {
            self.$el.find("#report_to_id")[0].selectize.addOption({
              id: self.model.get("report_to_id"),
              name: self.model.get("report_to_name"),
              employee_no: self.model.get("report_to_no")
            });
            self.$el.find("#report_to_id")[0].selectize.setValue(self.model.get("report_to_id"));
          }
          self.load_employee(query, callback);
          initial_selectize_report_to = true;
        },
        onItemAdd: function (value, $item) {
          if (!initial_selectize_report_to) { return false; }
          let slt_obj = self.$el.find("#report_to_id")[0].selectize.options[value];
          self.model.set({ "report_to_id": value, "report_to": value });
          self.model.set({ "report_to_no": slt_obj.report_to_no, "report_to_name": slt_obj.name });
        },
        onItemRemove: function () {
          self.model.set({ "report_to_id": null, "report_to": null });
          self.model.set({ "report_to_no": null, "report_to_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.employee_no) { text = text + item.employee_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1 item_option_selectize">' + text + '</span></div>';
          }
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
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Shift").toLowerCase() + ' ...';
      var $select = self.$el.find("#shift_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "code"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          if (!initial_selectize_shift && !!self.model.get("shift_id")) {
            self.$el.find("#shift_id")[0].selectize.addOption({
              id: self.model.get("shift_id"),
              name: self.model.get("shift_name"),
              code: self.model.get("shift_no"),
            });
            self.$el.find("#shift_id")[0].selectize.setValue(self.model.get("shift_id"));
          }
          self.load_shift(query, callback);
          initial_selectize_shift = true;
        },
        onItemAdd: function (value, $item) {
          if (!initial_selectize_shift) { return false; }
          let slt_obj = self.$el.find("#shift_id")[0].selectize.options[value];
          self.model.set("shift_id", value);
          self.model.set({ "shift_no": slt_obj.code, "shift_name": slt_obj.name });
        },
        onItemRemove: function () {
          self.model.set("shift_id", null);
          self.model.set({ "shift_no": null, "shift_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1 item_option_selectize">' + text + '</span></div>';
          }
        },
      });
    },
    load_overtime_type: function (query = '', callback) {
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
      var url = (self.getApp().serviceURL || "") + "/api/v1/overtime_type?results_per_page=10"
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
    selectize_overtime_type: function (input_id) {
      var self = this;
      let initial_selectize_overtime_type = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Overtime_Type").toLowerCase() + ' ...';
      var $select = self.$el.find("#overtime_type_id").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "code"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          if (!initial_selectize_overtime_type && !!self.model.get("overtime_type_id")) {
            self.$el.find("#overtime_type_id")[0].selectize.addOption({
              id: self.model.get("overtime_type_id"),
              name: self.model.get("overtime_type_name"),
              code: self.model.get("overtime_type_no"),
            });
            self.$el.find("#overtime_type_id")[0].selectize.setValue(self.model.get("overtime_type_id"));
          }
          self.load_overtime_type(query, callback);
          initial_selectize_overtime_type = true;
        },
        onItemAdd: function (value, $item) {
          if (!initial_selectize_overtime_type) { return false; }
          let slt_obj = self.$el.find("#overtime_type_id")[0].selectize.options[value];
          self.model.set("overtime_type_id", value);
          self.model.set({ "overtime_type_no": slt_obj.code, "overtime_type_name": slt_obj.name });
        },
        onItemRemove: function () {
          self.model.set("overtime_type_id", null);
          self.model.set({ "overtime_type_no": null, "overtime_type_name": null });
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="item_option_selectize">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1 item_option_selectize">' + text + '</span></div>';
          }
        },
      });
    },
  });
});
