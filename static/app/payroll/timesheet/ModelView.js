define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/TimesheetSchema.json");
  var Helper = require("app/common/Helper");

  var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
  var approve_status_arr = require('json!constant/approve_status.json');
  approve_status_arr = approve_status_arr.map(as_obj => ({
    ...as_obj, ...{ "text": gonrinApp().translate(as_obj.text) }
  }));

  // var emps = require('json!app/payroll/timesheet_summary/emps.json');
  let no_records_found = require('text!app/common/notification_content/no_records_found.html');

  let update_details = false;
  // var attendance_status = require("json!app/constant/attendance_status.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "timesheet",
    container_id: `#details_container`,
    details_data: [],
    elements_input_number: [],
    elements_input_text: ["shift1_in_time", "shift1_out_time", "shift2_in_time", "shift2_out_time",
      "shift3_in_time", "shift3_out_time", "shift4_in_time", "shift4_out_time",
      "regular_hrs", "overtime_hrs", "others_seconds", "total_hrs"],
    last_tab_ele: "total_hrs",
    first_tab_ele: "shift1_in_time",
    uiControl: {
      fields: [
        {
          field: "sheet_month",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: month_of_year_lst
        },
        {
          field: "status",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: approve_status_arr
        },
      ],
    },
    initialize: function () {
      this.details_data = [];
      this.temp_detail = {};

      this.initial_sheet = false;
    },
    render: function () {
      var self = this;

      self.container_id = `#details_container`;
      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        this.model.set("id", model_id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
            self.register_custom_events();
            self.initial_sheet = true;
          },
          error: function () {
            self.getApp().notify({ message: "System error, please try again later." }, { type: "danger" });
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
        self.set_default();
        self.initial_sheet = true;
      }
    },
    saveModel: function () {
      var self = this;

      self.details_normalization(true);
      if (!self.validate_data()) { return false; };
      console.log("self.model==========================", self.model.toJSON());

      self.model.save(null, {
        success: function (model, respose, options) {
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.error_message }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("error_occurred") }, { type: "danger" });
          }
        },
      });
    },
    post_data: function (data_post = null, url_path = null, method_ajax = "POST") {
      const self = this;
      if (!data_post || !url_path) { return false; }
      $.ajax({
        url: url_path,
        type: method_ajax,
        data: JSON.stringify(data_post),
        headers: { 'content-type': 'application/json' },
        dataType: 'json',
        beforeSend: function () { self.getApp().showloading(); },
        complete: function () { self.getApp().hideloading(); },
        success: function (response) {
          self.getApp().notify({ message: "Approve successfully." }, { type: "success" });
          self.getApp().router.refresh();
        },
        error: function (request, textStatus, errorThrown) {
          try {
            self.getApp().notify({ message: $.parseJSON(request.responseJSON).error_message }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: 'Có lỗi xảy ra lưu, vui lòng thử lại sau' }, { type: "danger" });
          }
        }
      });
    },
    details_normalization: function (update_details = false) {
      const self = this;
      if (!update_details) { self.model.unset("details"); return false; }
      // for (let i = 0; i < self.details_data.length; i++) {
      //   if (!self.details_data[i]?.id || !self.details_data[i]?.employee_id) {
      //     self.details_data.splice(i, 1);
      //     i--;
      //   }
      //   for (let i = 0; i < self.elements_input_number.length; i++) {
      //     const element = self.elements_input_number[i];
      //     if (!self.details_data[i][element]) { self.details_data[i][element] = 0 }
      //   }
      // }
      self.model.set("details", self.details_data);
    },
    validate_data: function () {
      var self = this;
      return true;
      let return_value = true;
      var keys = {
        "name": "Tên"
      }
      let notify_value = '';
      self.$el.find('.is-valid').removeClass('is-valid');
      self.$el.find('.is-invalid').removeClass('is-invalid');
      for (var i = 0; i < Object.keys(keys).length; i++) {
        var key = Object.keys(keys)[i];
        if (!self.model.get(key)) {
          notify_value = notify_value + keys[key] + ', ';
          self.$el.find('#' + key).addClass('is-invalid');
          if (key === 'start_time') {
            self.$el.find('#' + key).parent().find('input').addClass('is-invalid');
          }
          return_value = false;
        } else {
          self.$el.find('#' + key).addClass('is-valid');
          // if ((key !== "quocgia_id") && (key !== "gioi_tinh")) {
          //     self.model.set(key, self.model.get(key).trim());
          // }
        }
      };
      if (!return_value) {
        self.getApp().notify({ message: "Please fill in " + notify_value }, { type: 'warning' });
      }
      return return_value;
    },
    registerEvents: function () {
      const self = this;

      self.$el.find(`[btn-name="back"]`).unbind("click").bind("click", function () {
        Backbone.history.history.back();
      });
      // self.$el.find(`[btn-name="back"]`).unbind("click").bind("click", function () {
      //   self.getApp().getRouter().navigate(self.collectionName + "/collection");
      // });
      self.$el.find(`[btn-name="save"]`).unbind("click").bind("click", function () {
        self.saveModel();
      });
      self.$el.find(`[btn-name="delete"]`).unbind("click").bind("click", function () {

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

      });

      self.$el.find(`[btn-name="approve"]`).unbind("click").bind("click", function () {
        let data_post = { "status": "approved" };
        let model_id = self.getApp().getRouter().getParam("id");
        if (!model_id) { return false; }
        let path_ajax = self.getApp().serviceURL + self.urlPrefix + self.collectionName + "/" + model_id;
        let method_ajax = "PUT";
        self.post_data(data_post, path_ajax, method_ajax);
      });

      // self.$el.find('#sheet_month').combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: month_of_year_lst
      // });
      self.$el.find(`#sheet_year,#sheet_month,#sheet_start_day_of_month`).on('change.gonrin', function (event) {
        let the_year = self.$el.find("#sheet_year").val();
        let the_month = self.$el.find("#sheet_month").val() - 1;
        let the_day = self.$el.find("#sheet_start_day_of_month").val();
        let start_time = Math.floor(new Date(the_year, the_month, the_day, 0, 0, 0, 0).getTime() / 1000);
        let end_time = Math.ceil(new Date(new Date(the_year, (the_month + 1), the_day, 0, 0, 0, 0
        ).getTime() / 1000 - 1).getTime());

        self.model.set({ "start_time": start_time, "end_time": end_time });
        console.log("start_time,end_time====================================", start_time, end_time);
        if (self.initial_sheet) {
          self.get_details({ "employee_id": self.model.get("employee_id"), "department_id": self.model.get("department_id") });
        }
        // self.reloadCollection();
        // self.$el.find("#grid_search input").focus().select();
      });

      let start_time_str = moment.unix(parseInt(self.model.get("start_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      self.$el.find(`#start_time`).val(start_time_str);
      self.model.on("change:start_time", function (evt) {
        let start_time_str = moment.unix(parseInt(self.model.get("start_time")) ?? 0).format("DD/MM/YYYY HH:mm")
        self.$el.find(`#start_time`).val(start_time_str);
        // self.model.set({ "truong_hoc_cs_ktra": self.numberFormatting(self.model.get("truong_hoc_cs_ktra")) });
      });

      let end_time_str = moment.unix(parseInt(self.model.get("end_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      self.$el.find(`#end_time`).val(end_time_str);
      self.model.on("change:end_time", function (evt) {
        let end_time_str = moment.unix(parseInt(self.model.get("end_time")) ?? 0).format("DD/MM/YYYY HH:mm")
        self.$el.find(`#end_time`).val(end_time_str);
      });

      self.selectize_department();
      self.selectize_employee();

      // self.$el.find(`[data-controlcontainer]`).on("change", function (event) {
      //   let container_el = this.getAttribute("data-controlcontainer");
      //   console.log("container_el===================================", container_el);
      //   if (this.checked) {
      //     self.$el.find(`[data-container="${container_el}"]`).show();
      //   } else {
      //     self.$el.find(`[data-container="${container_el}"]`).hide();
      //   }
      // });

      self.$el.find(`[btn-name="timesheet_detail"]`).unbind("click").bind("click", function () {
        self.$el.find(`[data-controlcontainer="details_container"]`).prop('checked', true).change();
        self.$el.find(`[data-controlcontainer="infomation_container"]`).prop('checked', false).change();
      });

      self.$el.find(`[btn-name="generate_details"]`).unbind("click").bind("click", function () {
        let model_id = self.getApp().getRouter().getParam("id");
        self.generate_details({ timesheet_id: model_id })
      });

      let isSyncing = false;

      self.$el.find("#bottom_scrollbar").on("scroll", function () {
        if (!isSyncing) {
          isSyncing = true;
          self.$el.find(self.container_id).scrollLeft(this.scrollLeft);
          isSyncing = false;
        }
      });

      self.$el.find(self.container_id).on("scroll", function () {
        if (!isSyncing) {
          isSyncing = true;
          self.$el.find("#bottom_scrollbar").scrollLeft(this.scrollLeft);
          isSyncing = false;
        }
      });
    },
    set_default: function () {
      const self = this;

      const day_now = new Date();
      let curr_year = day_now.getFullYear();
      let curr_month = day_now.getMonth();
      // let curr_day = day_now.getDate();
      console.log("curr_date=====================", curr_year, curr_month);

      self.$el.find("#sheet_year").val(curr_year).change();
      self.$el.find("#sheet_month").data("gonrin").setValue((curr_month + 1));
      self.$el.find("#sheet_start_day_of_month").val(1).change();
      // self.$el.find(`[data-controlcontainer="details_container"]`).closest(`[data-key="label"]`).hide();
      self.$el.find("#btn_extention").hide();
      self.$el.find(`[btn-name="delete"]`).hide();
      self.$el.find(`[btn-name="approve"]`).hide();
      self.$el.find(self.container_id).html($(no_records_found).html(
        self.getApp().translate("no_records_found")));
    },
    register_custom_events: function () {
      const self = this;
      console.log("register_custom_events===========================================");
      self.$el.find(`[btn-name="save"]`).hide();
      // self.$el.find(`[data-controlcontainer="details_container"]`).prop('checked', true).change();
      if (self.model.get("status") === "approved") { self.$el.find(`[btn-name="approve"]`).hide(); }
      self.details_data = self.model.get("details");
      self.render_details();
    },
    register_additional_events: function () {
      return false;
    },
    update_bottom_scrollbar_inner_width: function () {
      // Dùng scrollWidth của table (hoặc của wrapper nếu phù hợp)
      // scrollWidth của table thể hiện chiều rộng toàn bộ nội dung (bao gồm overflow)
      let table_el = this.$el.find(this.container_id).find("table");
      const table_width = table_el[0].scrollWidth || table_el[0].offsetWidth;
      // const width = table.scrollWidth || table.offsetWidth;
      this.$el.find("#bottom_scrollbar_inner").css("width", table_width + "px");
      // bottomInner.style.width = width + 'px';
      return false;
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
      var url = (self.getApp().serviceURL || "") + self.urlPrefix + "department?results_per_page=10" +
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
    selectize_department: function (input_id) {
      var self = this;
      let initial_selectize_department = false;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Department").toLowerCase() + ' ...';
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        delimiter: ",",
        persist: false,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        load: function (query, callback) {
          let select_val = self.model.get("department_id");
          if (!initial_selectize_department && !!select_val) {
            self.$el.find("#department_id")[0].selectize.addOption({
              id: select_val,
              name: self.model.get("department_name"),
              department_no: self.model.get("department_no"),
              name_for_search: self.model.get("department_name"),
            });
            self.$el.find("#department_id")[0].selectize.setValue(select_val);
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
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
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
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Employee").toLowerCase() + ' ...';
      var $select = self.$el.find("#employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: placeholder_selectize,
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
    get_details: function (data_post = null) {
      const self = this;
      if (!data_post) { return false; };
      if (!!self.model.get("status") && self.model.get("status") == "approved") { return false; };

      let sheet_year = self.model.get("sheet_year");
      let sheet_month = self.model.get("sheet_month");
      let sheet_start_day_of_month = self.model.get("sheet_start_day_of_month");
      let start_time = self.model.get("start_time");
      let end_time = self.model.get("end_time");
      data_post = {
        ...data_post, ...{
          "sheet_year": sheet_year, "sheet_month": sheet_month,
          "sheet_start_day_of_month": sheet_start_day_of_month, "start_time": start_time, "end_time": end_time
        }
      }
      let path = self.getApp().serviceURL + self.urlPrefix + "manage_payroll/get_timesheet_details";
      $.ajax({
        url: path,
        type: "POST",
        data: JSON.stringify(data_post),
        headers: { 'content-type': 'application/json' },
        dataType: 'json',
        success: function (response) {
          self.getApp().notify({ message: "Get details successfully." }, { type: "success" });
          self.details_data = response["objects"];
          self.render_details();
          let model_json = self.model.toJSON();
          for (const [key, value] of Object.entries(response)) {
            if (key == "objects") { continue; }
            console.log(`${key}: ${value}`);
            if (model_json.hasOwnProperty(key)) { self.model.set(key, value); }
          }
          // self.getApp().router.refresh();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.error_msg }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("error_occurred") }, { type: "danger" });
          }
        },
      });
    },
    generate_details: function (data_post = null) {
      const self = this;
      if (!data_post) { return false; }
      // let data = JSON.stringify(stored_data_model);
      let path = self.getApp().serviceURL + self.urlPrefix + "manage_payroll/generate_timesheet_details";
      $.ajax({
        url: path,
        type: "POST",
        data: JSON.stringify(data_post),
        headers: { 'content-type': 'application/json' },
        dataType: 'json',
        beforeSend: function () { self.getApp().showloading(); },
        complete: function () { self.getApp().hideloading(); },
        success: function (response) {
          self.getApp().notify({ message: "Save successfully." }, { type: "success" });
          self.getApp().router.refresh();
        },
        error: function (xhr, status, error) {
          console.log("model, xhr, options=========================", xhr, status, error);
          try {
            self.getApp().notify({ message: xhr.responseJSON.error_msg }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("error_occurred") }, { type: "danger" });
          }
        },
      });
    },
    render_details: function (data = {}, start_time = 21) {
      const self = this;

      self.$el.find(self.container_id).html('');
      let the_year = self.$el.find("#sheet_year").val();
      let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      // let the_day = self.model.get("sheet_day");
      console.log("render_details=============", the_year, the_month);

      if (!self.details_data || self.details_data.length == 0) {
        self.$el.find(self.container_id).html($(no_records_found).html(
          self.getApp().translate("no_records_found")));
        self.$el.find(`#btn_add_timesheet_detail`).closest(`[data-key="container"]`).show();
        self.$el.find(`#btn_add_timesheet_detail`).unbind("click").bind("click", function () {
          self.$el.find(`#btn_add_timesheet_detail`).closest(`[data-key="container"]`).hide();
          self.add_detail_element();
        });
        return false;
      }
      if (!the_year || !the_month) { return false; }
      let days_html = '';
      let count_days = new Date(the_year, the_month, 0).getDate();
      let table_html = `<table class="table table-timesheet border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1" style="width: 40px;">#</th>                    
                        <th class="text-left" colspan="1" style="width: 120px;">Date</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 1 in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 1 out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 1 late in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 1 early out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 2 in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 2 out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 2 late in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 2 early out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 3 in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 3 out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 3 late in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 3 early out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 4 in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 4 out</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 4 late in</th>
                        <th class="text-center" colspan="1" style="width: 60px;">Shift 4 early out</th>
                        <th class="text-center" colspan="1" style="width: 80px;">Regular hrs</th> 
                        <th class="text-center" colspan="1" style="width: 80px;">Overtime hrs</th> 
                        <th class="text-center" colspan="1" style="width: 80px;">Others hrs</th> 
                        <th class="text-center" colspan="1" style="width: 80px;">Total hrs</th> 
                        <th class="text-center" colspan="1" style="width: 80px;">Standard hrs</th>  
                        <th class="th-common" style="width: 60px;"><div class="text-center">#</div></th>
                    </tr>
                </thead>
                <tbody>

                </tbody>
            </table>`;
      self.$el.find(self.container_id).html(table_html);

      function details_compare(a, b) {
        if (a.working_date < b.working_date) { return -1; }
        if (a.working_date > b.working_date) { return 1; }
        return 0;
      }
      let stt = 0;
      self.details_data.sort(details_compare);
      self.details_data.forEach((detail_object, index) => {
        let detail_ts_html = self.gen_ts_detail_row(detail_object, { stt: stt, days: count_days });
        let trow_ = $(detail_ts_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
        self.$el.find(self.container_id).find('table tbody').append(trow_);
        stt = stt + 1;
      });
      let add_button_html = `<div class="bottom-sticky-container">
          <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 my-2 btn-addtimesheet"
              btn-name="addtimesheetdetail"><i class="fas fa-solid fa-plus mr-2"></i>   
          <span class="text-dark">${self.getApp().translate("add")}</span></button></div>`;

      self.$el.find(self.container_id).append(add_button_html);

      // self.$el.find(self.container_id).find('table tbody tr').unbind("click").bind("click", function (event) {
      //   event.stopPropagation();
      //   let this1 = this;

      //   self.temp_detail = {};
      //   self.render_details();
      //   let detail_object_id = this1.dataset.detail_objectid;
      //   self.$el.find('tr').removeClass("bg_modify");
      //   self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).addClass("bg_modify");
      //   self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).attr("data-currinput", "1");
      //   self.gen_input_element(detail_object_id);
      // });

      self.$el.find(self.container_id).find('table tbody [data-act="delete"]').unbind("click").bind("click", function (event) {
        event.stopPropagation();
        var this_ = this;
        let message_ = `<div style="text-align:center" class="trash" data-class="confirm_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Xác nhận</p>
            <div style="text-align: center; font-size: 1.5rem;">
            <div class="mt-2">Bạn có chắc chắn muốn xóa?</div>
            </div>
        </div>`;
        gonrin.dialog.confirm(message_, function (result) {
          if (result) {
            let detail_object_id = this_.dataset.detail_objectid;
            self.$el.find(this_).closest('tr').remove();
            let message_delete = 'Xoá chi tiết hàng hóa thành công: ';
            for (let i = 0, len = self.details_data.length; i < len; i++) {
              if (self.details_data[i]?.id === detail_object_id) {
                message_delete = message_delete + (self.details_data[i]?.employee_name ?? '');
                self.details_data.splice(i, 1);
                i--;
              }
            }
            self.getApp().notify({ message: message_delete }, { type: "warning" });
          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }
      });

      self.$el.find(`[btn-name="addtimesheetdetail"]`).unbind("click").bind("click", function () {
        console.log(`addtimesheetdetail==============================================`);
        self.add_detail_element();
      });

      self.update_bottom_scrollbar_inner_width();
    },
    gen_ts_detail_row: function (ts_data = {}, extra_data = { days: 30 }) {
      var self = this;
      let days_html = '';
      let working_date = '';
      if (ts_data?.working_date) { working_date = moment.unix(parseInt(ts_data.working_date) ?? 0).format("DD/MM/YYYY") };
      function format_hours(timestamp = null) {
        let the_hour = timestamp ? moment.unix(parseInt(timestamp)).format("HH:mm") : '';
        return the_hour;
      }
      function seconds_to_hours(seconds = null) {
        let the_hour = seconds ? Math.ceil(seconds / 3600 * 100) / 100 : '';
        the_hour = self.getApp().format_number(the_hour);
        if (the_hour == '0') { the_hour = '' };
        return the_hour;
      }
      // let the_year = self.$el.find("#sheet_year").val();
      // let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      // if (!the_year || !the_month) { return false; }
      let row_html = `<tr class="" data-weekday="1" data-detail_objectid="${ts_data?.id ?? ''}" 
                data-employeeid="${ts_data?.employee_id ?? ''}">
                <td class="text-center" colspan="1" style="width: 40px;">
                    <div class="td-text-center">${(extra_data?.stt + 1) ?? 1}</div></td>       
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="working_date">
                  <div class="text-left">${working_date}</div></td>
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift1_in_time">
                    <div class="text-right">${format_hours(ts_data?.shift1_in_time)}</div></td>
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift1_out_time">
                    <div class="text-right">${format_hours(ts_data?.shift1_out_time)}</div></td>
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift1_late_in_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift1_late_in_sec)}</div></td>
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift1_early_out_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift1_early_out_sec)}</div></td>          
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift2_in_time">
                    <div class="text-right">${format_hours(ts_data?.shift2_in_time)}</div></td>    
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift2_out_time">
                    <div class="text-right">${format_hours(ts_data?.shift2_out_time)}</div></td>  
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift2_overtime_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift2_late_in_sec)}</div></td>   
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift2_late_in_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift2_early_out_sec)}</div></td>   
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift3_in_time">
                    <div class="text-right">${format_hours(ts_data?.shift3_in_time)}</div></td>    
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift3_out_time">
                    <div class="text-right">${format_hours(ts_data?.shift3_out_time)}</div></td> 
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift3_late_in_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift3_late_in_sec)}</div></td>  
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift3_early_out_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift3_early_out_sec)}</div></td>                 
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift4_in_time">
                    <div class="text-right">${format_hours(ts_data?.shift4_in_time)}</div></td> 
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift4_out_time">
                    <div class="text-right">${format_hours(ts_data?.shift4_out_time)}</div></td> 
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift4_late_in_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift4_late_in_sec)}</div></td>  
                <td class="text-center" colspan="1" style="width: 60px;" data-ele="shift4_early_out_sec">
                    <div class="text-right">${seconds_to_hours(ts_data?.shift4_early_out_sec)}</div></td>  
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="regular_seconds">
                    <div class="text-right">${seconds_to_hours(ts_data?.regular_seconds)}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="overtime_seconds">
                    <div class="text-right">${seconds_to_hours(ts_data?.overtime_seconds)}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="others_seconds">
                    <div class="text-right">${seconds_to_hours(ts_data?.others_seconds)}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="total_seconds">
                    <div class="text-right">${seconds_to_hours(ts_data?.total_seconds)}</div></td> 
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="standard_seconds">
                    <div class="text-right">${seconds_to_hours(ts_data?.standard_seconds)}</div></td>                          
                <td class="text-center" colspan="1" style="width: 60px;">
                    <div class="td-text-center" data-act="delete" data-detail_objectid="${ts_data?.id ?? ''}">
                    <div type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                    <span class="fas fa-solid fa-trash hover-pointer hover-grow1"></span></div></div></td>
            </tr>`;
      return row_html;
      // self.$el.find(self.container_id).find('table tbody').append(row_html);
    },
    add_detail_element: function () {
      this.getApp().getRouter().navigate("employee_shift/collection");
      // let ts_uid = gonrin.uuid();
      // this.details_data.push({ "id": ts_uid });
      // this.render_details();
      // this.gen_input_element(ts_uid)
    },
    gen_input_element: function (detail_objectid = null) {
      const self = this;
      // self.temp_detail = {};
      console.log("gen_input_element_detail_objectid============", detail_objectid);
      let list_num_element = self.elements_input_number;
      let list_text_element = self.elements_input_text;
      let list_element = [...list_num_element, ...list_text_element];
      let detail_object = {};
      let tss_detail_uid = detail_objectid;
      self.details_data.forEach(element => {
        if (element?.id == tss_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }

      let input_ele = {};

      for (let i = 0; i < list_num_element.length; i++) {
        const element = list_num_element[i];
        input_ele[element] = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
          `td[data-ele="${element}"]`);
        input_ele[element].find("div").html($(`<input type="number" data-id="${element}" 
                    class="form-control text-center">`).val(detail_object[element] || 0)
        );
      }

      for (let i = 0; i < list_text_element.length; i++) {
        const element = list_text_element[i];
        input_ele[element] = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
          `td[data-ele="${element}"]`);
        input_ele[element].find("div").html($(`<input type="text" data-id="${element}" 
                    class="form-control text-center">`).val(detail_object[element] || "")
        );
      }

      for (let i = 0; i < list_element.length; i++) {
        const element = list_element[i];
        input_ele[element].unbind("click").bind("click", function (event) {
          event.stopPropagation();
        });
        input_ele[element].find("input").off("change").on("change", function (event) {
          // let quantity_value = this.value;
          self.process_ts_details(detail_objectid, { [element]: this.value });
        });
      }
      self.$el.find(`tr[data-detail_objectid="${detail_objectid}"] 
        td[data-ele="${self.first_tab_ele}"] input`).focus();

      let tabPressed = false;
      self.$el.find(self.container_id).on("keydown", function (event) {
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = true; }
      });
      self.$el.find(self.container_id).on("keyup", function (event) {
        if (event.keyCode === 9) { tabPressed = false; }
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = false; }
        if (event.keyCode === 9 && event.shiftKey) { tabPressed = false; }
      });

      self.$el.find(`tr[data-detail_objectid="${detail_objectid}"] td[data-ele="${self.last_tab_ele}"] input`
      ).off("blur").on("blur", function (event) {
        if (!tabPressed) { return; }
        let next_detail_uid = null;
        for (let i = 0; i < self.details_data.length; i++) {
          if (self.details_data[i].id != detail_objectid) { continue; }
          if (!self.details_data[i + 1]) { break; }
          next_detail_uid = self.details_data[i + 1].id;
        }
        self.temp_detail = {};
        self.render_details();
        if (!!next_detail_uid) {
          self.$el.find('tr').removeClass("bg_modify");
          self.$el.find(`tr[data-detail_objectid="${next_detail_uid}"]`).addClass("bg_modify");
          self.$el.find(`tr[data-detail_objectid="${next_detail_uid}"]`).attr("data-currinput", "1");
          self.gen_input_element(next_detail_uid);
        } else {
          self.add_detail_element();
        }
      });
    },
    get_input_element: function (detail_objectid = null) {
      const self = this;
      if (!detail_objectid) { return { "employee_ele": null, "attendances_ele": null, "shift1_in_time_ele": null }; }
    },
    process_ts_details: function (tss_detail_uid = null, object_data = {}) {
      const self = this;
      if (!tss_detail_uid) { return false; }
      console.log("process_ts_details", tss_detail_uid, object_data);

      let process_modify = false;
      self.details_data.forEach(element => {
        if (element?.id == tss_detail_uid) {
          process_modify = true;
          for (const key in object_data) {
            if (Object.prototype.hasOwnProperty.call(object_data, key)) {
              element[key] = object_data[key];
            }
          }
          let ivt_qty_value = parseFloat(element?.ivt_qty || 0) || 0;
          let wh_qty_value = parseFloat(element?.wh_qty || 0) || 0;
          let ivt_value_value = parseFloat(element?.ivt_value || 0) || 0;
          let wh_value_value = parseFloat(element?.wh_value || 0) || 0;

          element["gap_qty"] = wh_qty_value - ivt_qty_value;
          element["gap_value"] = wh_value_value - ivt_value_value;
          console.log("process_ts_details======================",
            element, ivt_qty_value, wh_qty_value, ivt_value_value, wh_value_value);


          self.$el.find(`tr[data-detail_objectid="${tss_detail_uid}"]`).find(`td[data-ele="gap_qty"] div`
          ).html(self.getApp().format_number(element["gap_qty"]));
          self.$el.find(`tr[data-detail_objectid="${tss_detail_uid}"]`).find(`td[data-ele="gap_value"] div`
          ).html(self.getApp().format_number(element["gap_value"]));
        }
      });
      if (!process_modify) {
        self.details_data.push({ ...{ "id": tss_detail_uid, ...object_data } })
      }
      // self.calculate_net_amount();
      return true;
    },
    check_hang_hoa_modify_tontai: function (detail_id = null, employee_id = null, unit_uid = null) {
      if (!employee_id) {
        return true;
      }
      let ret_val = false;
      this.details_data.forEach(element => {
        if (element?.employee_id == employee_id) {
          ret_val = true;
          if (element?.id == detail_id) {
            ret_val = false;
          }
        }
      });
      return ret_val;
    },
  });
});
