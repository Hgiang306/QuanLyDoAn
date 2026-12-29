define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/PayrollSchema.json");
  var Helper = require("app/common/Helper");

  var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
  var emps = require('json!app/payroll/detail/emps.json');
  let no_records_found = require('text!app/common/notification_content/no_records_found.html');

  // var attendance_status = require("json!app/constant/attendance_status.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "payroll",
    container: `#details_container`,
    container_id: `#details_container`,
    details_data: [],
    temp_details: {},
    elements_input_number: ["present", "absent", "gross_salary", "allowance_amount", "deduction", "net_salary"],
    elements_input_text: [],
    last_tab_ele: "net_salary",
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
          field: "active",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: [
            { text: "Active", value: true },
            { text: "Lock", value: false },
          ]
        },
      ],
    },
    initialize: function () {
      this.details_data = [];
      self.container = `#details_container`;
      self.container_id = `#details_container`;
      self.temp_details = {}
    },
    render: function () {
      var self = this;

      self.container = `#details_container`;
      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        this.model.set("id", model_id);
        this.model.fetch({
          success: function (data) {
            self.registerEvents();
            self.applyBindings();
            self.register_custom_events();
          },
          error: function () {
            self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
        self.set_default();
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

      // self.$el.find('#sheet_month').combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: month_of_year_lst
      // });


      self.$el.find(`[btn-name="back"]`).unbind("click").bind("click", function () {
        self.getApp().getRouter().navigate(self.collectionName + "/collection");
      });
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


      self.$el.find(`#sheet_year,#sheet_month,#sheet_day`).on('change.gonrin', function (event) {
        let the_year = self.$el.find("#sheet_year").val();
        let the_month = self.$el.find("#sheet_month").val() - 1;
        let the_day = self.$el.find("#sheet_day").val();
        let start_time = Math.floor(new Date(the_year, the_month, the_day, 0, 0, 0, 0).getTime() / 1000);
        let end_time = Math.ceil(new Date(new Date(the_year, (the_month + 1), the_day, 0, 0, 0, 0
        ).getTime() / 1000 - 1).getTime());

        self.model.set({ "start_time": start_time, "end_time": end_time });
        console.log("start_time,end_time====================================", start_time, end_time);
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
      self.selectize_timesheet_summary();

      self.$el.find(`[data-controlcontainer]`).on("change", function (event) {
        let container_el = this.getAttribute("data-controlcontainer");
        console.log("container_el===================================", container_el);
        // let checkbox = this.checked;
        if (this.checked) {
          self.$el.find(`[data-container="${container_el}"]`).show();
        } else {
          self.$el.find(`[data-container="${container_el}"]`).hide();
        }
      });

      self.$el.find(`[btn-name="btn_details"]`).unbind("click").bind("click", function () {
        self.$el.find(`[data-controlcontainer="details_container"]`).prop('checked', true).change();
        self.$el.find(`[data-controlcontainer="infomation_container"]`).prop('checked', false).change();
      });

      self.$el.find(`[btn-name="generate_payrolls"]`).unbind("click").bind("click", function () {
        let model_id = self.getApp().getRouter().getParam("id");
        self.generate_payrolls({ payroll_id: model_id })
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
      // self.$el.find("#sheet_day").val(curr_day).change();
      self.$el.find("#btn_extention").hide();
      self.$el.find(`[btn-name="delete"]`).hide();
    },
    register_custom_events: function () {
      const self = this;

      self.$el.find(`[data-controlcontainer="details_container"]`).prop('checked', true).change();
      console.log("register_custom_events===========================================");

      self.$el.find(`[data-container="detail_container"]`).show();
      self.details_data = self.model.get("details");
      self.render_details();

      self.$el.find('#btn_add_detail').unbind("click").bind("click", function () {
        self.add_detail_element();
      });
    },
    register_additional_events: function () {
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
            { 'name_for_search': { '$likeI': self.getApp().convert_khongdau(query) } },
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
        // maxItems: 1,
        maxItems: 20,
        plugins: ["remove_button"],
        delimiter: ",",
        persist: false,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Department").toLowerCase() + ' ...',
        selectOnTab: true,
        load: function (query, callback) {
          let departments_arr = self.model.get('departments') || [];
          if (count == 0 && departments_arr.length > 0) {
            let departments_id_arr = [];
            departments_arr.forEach(element => {
              departments_id_arr.push(element?.id);
              self.$el.find('#departments')[0].selectize.addOption({
                id: element.id,
                name: element?.name,
                name_for_search: element?.name_for_search,
                department_no: element?.department_no,
              })
            });
            self.$el.find('#departments')[0].selectize.setValue(departments_id_arr);
            count += 1;
          }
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
          let slt_obj = self.$el.find("#departments")[0].selectize.options[value];
          delete slt_obj["$order"];
          let model_departments = self.model.get("departments") || [];
          console.log("model_departments========", model_departments);
          model_departments.push({
            "id": value
          });
          self.model.set({ "departments": model_departments });
        },
        onItemRemove: function (value) {
          let model_departments = self.model.get("departments");
          for (var i = 0; i < model_departments.length; i++) {
            if (model_departments[i]?.financial_paper_uid === value) {
              model_departments.splice(i, 1);
              i--;
            }
          }
          console.log("model_departments========", value, model_departments);
          self.model.set({ "departments": model_departments });
        }
      });
    },
    load_timesheet_summary: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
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
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/timesheet_summary?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          let selectize_options = [];
          for (let i = 0; i < response.objects.length; i++) {
            if (!response.objects[i]?.id) { continue }
            let base_obj = {
              "id": response.objects[i]?.id,
              "code": response.objects[i]?.code,
              "name": response.objects[i]?.name,
              "name_for_search": response.objects[i]?.name_for_search
            };
            selectize_options.push(base_obj);
          }
          console.log("selectize_options", selectize_options);
          callback(selectize_options);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_timesheet_summary: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#timesheet_summary_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "code"],
        preload: true,
        placeholder: 'Choose timesheet summary ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          let select_val = self.model.get("timesheet_summary_id");
          let select_obj = self.model.get("timesheet_summary");
          if (!!select_val) {
            self.$el.find("#timesheet_summary_id")[0].selectize.addOption({
              id: select_val,
              name: select_obj?.name,
              name_for_search: select_obj?.name_for_search,
              code: select_obj?.code,
            });
            self.$el.find("#timesheet_summary_id")[0].selectize.setValue(select_val);
          }
          self.load_timesheet_summary(query, callback);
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
            return '<div><span class="px-1">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#timesheet_summary_id")[0].selectize.options[value];
          self.model.set("timesheet_summary_id", value);
          self.model.set("timesheet_summary", slt_obj);
        },
        onItemRemove: function () {
          self.model.set("timesheet_summary_id", null);
          self.model.set("timesheet_summary", null);
        },
      });
    },

    generate_payrolls: function (data_post = null) {
      const self = this;
      if (!data_post) { return false; }
      // let data = JSON.stringify(stored_data_model);
      let path = self.getApp().serviceURL + self.urlPrefix + "manage_payroll/generate_details";
      $.ajax({
        url: path,
        type: "POST",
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
          self.getApp().notify({ message: "Save successfully." }, { type: "success" });
          self.getApp().router.refresh();
        },
        error: function (xhr, options, model) {
          try {
            console.log("generate_payrolls_error------------------", xhr, options, xhr.responseJSON);

            self.getApp().notify({ message: xhr.responseJSON.error_msg }, { type: "danger" });
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });
          }
        },
      });
    },

    load_ts_employee: function (query = '', callback, tss_detail_uid = null) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'employee_no': { '$likeI': query } }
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
      // if (!!self.viewData?.project_id) {
      //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
      // }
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
    selectize_ts_employee: function (tss_detail_uid = null) {
      var self = this;
      if (!tss_detail_uid) { return false; }
      let { employee_ele, present_ele } = self.get_input_element(tss_detail_uid);
      if (!employee_ele) { return false; }
      employee_ele.addClass("form-control");
      let employee_id = null, detail_object = {};
      self.details_data.forEach(element => {
        if (element?.id == tss_detail_uid) { employee_id = element.employee_id; detail_object = element; }
      });
      var count = 0;
      var $select = employee_ele.selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no"],
        preload: true,
        placeholder: 'Choose employee ....',
        selectOnTab: true,
        load: function (query, callback) {
          if (count == 0 && !!employee_id) {
            employee_ele[0].selectize.addOption({
              id: employee_id,
              name: detail_object?.employee_name,
              name_for_search: detail_object?.employee_name_for_search,
              employee_no: detail_object?.employee_code
            })
            employee_ele[0].selectize.setValue(employee_id);
            count += 1;
          }
          self.load_ts_employee(query, callback);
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
            return '<div><div class="px-0 employee_option_selectize">' + text + '</div></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = employee_ele[0].selectize.options[value];
          let check_hang_hoa_modify_tontai = self.check_hang_hoa_modify_tontai(tss_detail_uid, value);
          if (check_hang_hoa_modify_tontai) {
            self.getApp().notify({
              message: `Nhân viên (${slt_obj?.employee_no || ''} ${slt_obj?.name || ''}) 
              đã tồn tại!` }, { type: "warning" });
            employee_ele[0].selectize.clear();
            employee_ele[0].selectize.clearOptions();
            employee_ele[0].selectize.load(function (callback) {
              self.load_ts_employee('', callback, tss_detail_uid);
            });
            self.$el.find(`tr[data-detail_objectid="${tss_detail_uid}"]`).find(
              `td[data-ele="employee_code"] div`).html('');

            return false;
          }
          // delete slt_obj["$order"];
          self.temp_details['employee_id'] = value;
          self.temp_details['employee_code'] = slt_obj?.employee_no;
          self.temp_details['employee_name'] = slt_obj?.name;
          self.temp_details['employee_name_for_search'] = slt_obj?.name_for_search;
          self.temp_details['employee'] = {
            employee_code: slt_obj?.employee_no,
            name: slt_obj?.name,
            name_for_search: slt_obj?.name_for_search,
          }

          self.process_detail(tss_detail_uid, {
            "employee_id": value,
            "employee": self.temp_details['employee']
          });
          self.$el.find(`tr[data-detail_objectid="${tss_detail_uid}"]`).find(
            `td[data-ele="employee_code"] div`).html(slt_obj?.employee_no || '');
          present_ele.focus();
        },
        onItemRemove: function () {
          self.temp_details['employee_id'] = null;
          self.temp_details['employee_code'] = null;
          self.temp_details['employee_name'] = null;
          self.temp_details['employee_name_for_search'] = null;
          self.temp_details['employee'] = null;
          self.process_detail(tss_detail_uid,
            { "employee_uid": null, "employee": null });

          unit_ele[0].selectize.clear();
          unit_ele[0].selectize.clearOptions();

          unit_ele[0].selectize.load(function (callback) {
            self.load_gr_unit('', callback, tss_detail_uid);
          });
        },
        onInitialize: function () {
          employee_ele[0].selectize.focus();
        },
      });
    },

    render_details: function (data = {}, start_time = 21) {
      const self = this;

      self.$el.find(self.container_id).html('');
      if (!self.details_data || self.details_data.length == 0) {
        self.$el.find(self.container_id).html($(no_records_found).html(
          self.getApp().translate("no_records_found")));
        self.$el.find(`#btn_add_payroll_detail`).closest(`[data-key="container"]`).show();
        self.$el.find(`#btn_add_payroll_detail`).unbind("click").bind("click", function () {
          // self.$el.find(`#btn_add_payroll_detail`).closest(`[data-key="container"]`).hide();
          self.add_detail_element();
        });
        return false;
      }

      self.$el.find(`#btn_add_detail`).hide();

      // "present", "absent", "gross_salary", "allowance_amount", "allowances", "deduction", "deductions", "net_salary", 
      let table_html = `<table class="table table-timesheet border mb-0">
              <thead class="table-light fw-semibold">
                  <tr class="align-middle">
                      <th class="text-center" colspan="1" style="width: 40px;">#</th>
                      <th class="text-center" colspan="1" style="width: 250px;">Employee</th>   
                      <th class="text-center" colspan="1" style="width: 90px;">Present</th>        
                      <th class="text-center" colspan="1" style="width: 90px;">Absent</th>        
                      <th class="text-center" colspan="1" style="width: 120px;">Gross Salary</th>        
                      <th class="text-center" colspan="1" style="width: 90px;">Allowances</th>        
                      <th class="text-center" colspan="1" style="width: 90px;">Deduction</th>        
                      <th class="text-center" colspan="1" style="width: 120px;">Net Salary</th>                      
                      <th class="th-common" style="width: 60px;"><div class="text-center">#</div></th>   
                  </tr>
              </thead>
              <tbody>
              </tbody>
          </table>`;
      self.$el.find(self.container_id).html(table_html);

      let stt = 0;
      self.details_data.forEach((detail_object, index) => {
        let detail_ts_html = self.gen_detail_row(detail_object, { stt: stt });
        let trow_ = $(detail_ts_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
        self.$el.find(self.container_id).find('table tbody').append(trow_);
        stt = stt + 1;
      });
      let add_button_html = `<div class="bottom-sticky-container">
          <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 my-2 btn-addtimesheet"
              btn-name="adddetail"><i class="fas fa-solid fa-circle-plus mr-2"></i>   
          <span class="text-dark">${self.getApp().translate("add")}</span></button></div>`;

      self.$el.find(self.container_id).append(add_button_html);

      self.$el.find(self.container_id).find('table tbody tr').unbind("click").bind("click", function (event) {
        event.stopPropagation();
        let this1 = this;

        self.temp_detail = {};
        self.render_details();
        let detail_object_id = this1.dataset.detail_objectid;
        self.$el.find('tr').removeClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).addClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).attr("data-currinput", "1");
        self.gen_input_element(detail_object_id);
      });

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

      self.$el.find(`[btn-name="adddetail"]`).unbind("click").bind("click", function () {
        self.add_detail_element();
      });
    },
    gen_detail_row: function (dtl_data = {}, extra_data = { days: 30 }) {
      const self = this;
      let detail_type = '-';
      // for (let i = 0; i < detail_type_arr.length; i++) {
      //   if (detail_type_arr[i].value == dtl_data.type) {
      //     detail_type = detail_type_arr[i].text;
      //   }
      // }
      let employee_text = "", present = "";
      if (!!dtl_data?.employee && !!dtl_data.employee?.employee_no) {
        employee_text = employee_text + dtl_data.employee.employee_no + ' - ';
      }
      if (!!dtl_data?.employee && !!dtl_data?.employee?.name) {
        employee_text = employee_text + dtl_data.employee.name;
      }
      let row_html = `<tr class="" data-weekday="1" data-detail_objectid="${dtl_data?.id ?? ''}" 
            data-employeeid="${dtl_data?.employee_id ?? ''}">
            <td class="text-center" colspan="1" style="width: 40px;">
                <div class="td-text-center">${(extra_data?.stt + 1) ?? 1}</div></td>
            <td class="" colspan="1" style="width: 250px;" data-ele="employee">
                <div class="text-left">${employee_text}</div></td>  
            <td class="px-75" colspan="1" style="width: 90px;" data-ele="present">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.present) ?? '0'}</div></td>    
            <td class="px-75" colspan="1" style="width: 90px;" data-ele="absent">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.absent) ?? '0'}</div></td>  
            <td class="px-75" colspan="1" style="width: 120px;" data-ele="gross_salary">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.gross_salary) ?? '0'}</div></td>  
            <td class="px-75" colspan="1" style="width: 90px;" data-ele="allowance_amount">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.allowance_amount) ?? '0'}</div></td>  
            <td class="px-75" colspan="1" style="width: 90px;" data-ele="deduction">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.deduction) ?? '0'}</div></td>  
            <td class="px-75" colspan="1" style="width: 120px;" data-ele="net_salary">
                <div class="td-text-center">${gonrinApp().format_number(dtl_data?.net_salary) ?? '0'}</div></td>              
            <td class="text-center" colspan="1" style="width: 60px;">
                <div class="td-text-center" data-act="delete" data-detail_objectid="${dtl_data?.id ?? ''}">
                <div type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                <span class="fas fa-solid fa-trash hover-pointer hover-grow1"></span></div></div></td>
        </tr>`;
      return row_html;
    },
    add_detail_element: function () {
      let pr_uid = gonrin.uuid();
      this.details_data.push({ "id": pr_uid });
      this.render_details();
      this.gen_input_element(pr_uid)
    },
    gen_input_element: function (detail_objectid = null) {
      const self = this;
      console.log("detail_objectid============", detail_objectid);
      let list_num_element = self.elements_input_number;
      let list_text_element = self.elements_input_text;
      let list_element = [...list_num_element, ...list_text_element];
      let detail_object = {};
      let tss_detail_uid = detail_objectid;
      self.details_data.forEach(element => {
        if (element?.id == tss_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }

      let employee_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="employee"]`);
      // let attendances_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
      //   `td[data-key="attendance"]`);
      // let work_days_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
      //     `td[data-ele="ivt_qty"]`);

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
      self.selectize_ts_employee(detail_objectid);

      employee_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      // attendances_ele.unbind("click").bind("click", function (event) {
      //   event.stopPropagation();
      // });
      // work_days_ele.unbind("click").bind("click", function (event) {
      //     event.stopPropagation();
      // });

      for (let i = 0; i < list_element.length; i++) {
        const element = list_element[i];
        input_ele[element].unbind("click").bind("click", function (event) {
          event.stopPropagation();
        });
        input_ele[element].find("input").off("change").on("change", function (event) {
          // let quantity_value = this.value;
          self.process_detail(detail_objectid, { [element]: this.value });
        });
      }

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
      self.$el.find(`tr[data-detail_objectid="${detail_objectid}"] td[data-ele="code"] input`).focus();
    },
    get_input_element: function (detail_objectid = null) {
      const self = this;
      if (!detail_objectid) { return { "employee_ele": null, "attendances_ele": null, "work_days_ele": null }; }

      let employee_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="employee"] div`);
      let present_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="present"] input`);
      return { "employee_ele": employee_ele, "present_ele": present_ele };
    },
    process_detail: function (tss_detail_uid = null, object_data = {}) {
      const self = this;
      if (!tss_detail_uid) { return false; }
      console.log("process_detail", tss_detail_uid, object_data);

      let process_modify = false;
      self.details_data.forEach(element => {
        if (element?.id == tss_detail_uid) {
          process_modify = true;
          for (const key in object_data) {
            if (Object.prototype.hasOwnProperty.call(object_data, key)) {
              element[key] = object_data[key];
            }
          }

        }
      });
      console.log("elf.details_data=============================", self.details_data);

      if (!process_modify) {
        self.details_data.push({ ...{ "id": tss_detail_uid, ...object_data } })
      }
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
