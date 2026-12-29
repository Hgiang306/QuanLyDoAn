define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/PayrollTypeSchema.json");
  var Helper = require("app/common/Helper");

  var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
  var emps = require('json!app/payroll/detail/emps.json');

  // var attendance_status = require("json!app/constant/attendance_status.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "payroll_type",
    container: `#details_container`,
    container_id: `#details_container`,
    timesheets_data: [],
    elements_input_number: ["work_days", "annual_leave", "unpaid_leave", "weekend_work", "public_holiday", "total_workdays"],
    elements_input_text: [],
    last_tab_ele: "total_workdays",
    uiControl: {
      fields: [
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
      this.timesheets_data = [];
      self.container = `#details_container`;
      self.container_id = `#details_container`;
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


      // self.$el.find(`#sheet_year,#sheet_month,#sheet_day`).on('change.gonrin', function (event) {
      //   let the_year = self.$el.find("#sheet_year").val();
      //   let the_month = self.$el.find("#sheet_month").val() - 1;
      //   let the_day = self.$el.find("#sheet_day").val();
      //   let start_time = Math.floor(new Date(the_year, the_month, the_day, 0, 0, 0, 0).getTime() / 1000);
      //   let end_time = Math.ceil(new Date(new Date(the_year, (the_month + 1), the_day, 0, 0, 0, 0
      //   ).getTime() / 1000 - 1).getTime());

      //   self.model.set({ "start_time": start_time, "end_time": end_time });
      //   console.log("start_time,end_time====================================", start_time, end_time);
      //   // self.reloadCollection();
      //   // self.$el.find("#grid_search input").focus().select();
      // });

      // let start_time_str = moment.unix(parseInt(self.model.get("start_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      // self.$el.find(`#start_time`).val(start_time_str);
      // self.model.on("change:start_time", function (evt) {
      //   let start_time_str = moment.unix(parseInt(self.model.get("start_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      //   self.$el.find(`#start_time`).val(start_time_str);
      //   // self.model.set({ "truong_hoc_cs_ktra": self.numberFormatting(self.model.get("truong_hoc_cs_ktra")) });
      // });

      // let end_time_str = moment.unix(parseInt(self.model.get("end_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      // self.$el.find(`#end_time`).val(end_time_str);
      // self.model.on("change:end_time", function (evt) {
      //   let end_time_str = moment.unix(parseInt(self.model.get("end_time")) ?? 0).format("DD/MM/YYYY HH:mm")
      //   self.$el.find(`#end_time`).val(end_time_str);
      // });

      self.selectize_department();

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
    },
    set_default: function () {
      const self = this;

      const day_now = new Date();
      let curr_year = day_now.getFullYear();
      let curr_month = day_now.getMonth();
      // let curr_day = day_now.getDate();
      console.log("curr_date=====================",day_now, curr_year, curr_month, curr_day);

      // self.$el.find("#sheet_year").val(curr_year).change();
      // self.$el.find("#sheet_month").data("gonrin").setValue((curr_month + 1));
      self.$el.find("#sheet_day").val(curr_day).change();
    },
    register_custom_events: function () {
      const self = this;
      console.log("register_custom_events===========================================");

      self.render_table();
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

    render_table: function (data = {}, start_time = 21) {
      var self = this;

      let table_data = [];
      table_data = emps.objects;
      self.$el.find(self.container).html('');
      // let the_year = self.$el.find("#sheet_year").val();
      // let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;

      // if (!the_year || !the_month) { return false; }
      let days_html = '';
      // let count_days = new Date(the_year, the_month, 0).getDate();
      // for (let index = 1; index <= count_days; index++) {
      //   let weekday = new Date(the_year, the_month, index).getDay();
      //   let weekday_str = 'T' + (weekday + 1);

      //   if (weekday == 0) { weekday_str = 'CN'; }

      //   days_html = days_html + `<th class="text-center" colspan="1" style="width: 60px;">
      //           <div>${index}/${the_month + 1}</div><div>${weekday_str}</div></th>`;
      // }
      let table_html = `<table class="table table-timesheet border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1" style="width: 40px;">#</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Mã số</th>
                        <th class="text-center" colspan="1" style="width: 300px;">Họ tên</th>                        
                        <th class="text-center" colspan="1" style="width: 60px;"> &#8721; </th>


                        <th class="text-center" colspan="1" style="width: 120px;">Ngày công</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Không phép</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Công CN</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Công lễ</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Tổng công</th>
                    </tr>
                </thead>
                <tbody>

                </tbody>
            </table>`;
      self.$el.find(self.container).html(table_html);
      table_data.forEach((element, index) => {
        self.render_employee_row(element, { stt: index, days: 31 });
      });
    },
    render_employee_row: function (employee_data = {}, extra_data = { days: 30 }) {
      var self = this;
      let days_html = '';
      // let the_year = self.$el.find("#sheet_year").val();
      // let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      // if (!the_year || !the_month) { return false; }
      // for (let index = 1; index <= extra_data.days; index++) {
      //   let weekday = new Date(the_year, the_month, index).getDay();
      //   let background_color = 'background-color: #f0f8ff;';
      //   if (weekday == 6) { background_color = 'background-color: #0bfa0b2c;'; }
      //   if (weekday == 0) { background_color = 'background-color: #fa270b2c;'; }
      //   days_html = days_html +
      //     `<td class="text-center" colspan="1" style="width: 40px; ${background_color}">
      //               <div class="d${index}" data-key="d${index}" >${employee_data[`d${index}`] ?? ''}</div></td>`;
      // }
      let row_html = `<tr class="" data-weekday="1" data-sheetid="${employee_data?.id ?? ''}" 
                data-employeeid="${employee_data?.employee_id ?? ''}">
                <td class="text-center" colspan="1" style="width: 40px;">${(extra_data?.stt + 1) ?? 1}</td>
                <td class="text-center" colspan="1" style="width: 120px;">${employee_data?.employee_code ?? ''}</td>
                <td class="px-75" colspan="1" style="width: 300px;">${employee_data?.employee_name ?? ''}</td>                        
                <td class="text-center" colspan="1" style="width: 60px;">
                <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                <i class="fas fa-solid fa-circle-plus"></i></button></td>

                <td class="text-center" colspan="1" style="width: 120px;">Ngày công</td>
                <td class="text-center" colspan="1" style="width: 120px;">Không phép</td>
                <td class="text-center" colspan="1" style="width: 120px;">Công CN</td>
                <td class="text-center" colspan="1" style="width: 120px;">Công lễ</td>
                <td class="text-center" colspan="1" style="width: 120px;">Tổng công</td>
            </tr>`;

      self.$el.find(self.container).find('table tbody').append(row_html);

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
      let { employee_ele, unit_ele, quantity_ele } = self.get_input_element(tss_detail_uid);
      if (!employee_ele) { return false; }
      employee_ele.addClass("form-control");
      let employee_id = null, detail_object = {};
      self.timesheets_data.forEach(element => {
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
          self.temp_timesheet['employee_id'] = value;
          self.temp_timesheet['employee_code'] = slt_obj?.employee_no;
          self.temp_timesheet['employee_name'] = slt_obj?.name;
          self.temp_timesheet['employee_name_for_search'] = slt_obj?.name_for_search;
          self.temp_timesheet['employee'] = {
            employee_code: slt_obj?.employee_no,
            name: slt_obj?.name,
            name_for_search: slt_obj?.name_for_search,
          }

          self.process_ts_details(tss_detail_uid, {
            "employee_id": value,
            "employee": self.temp_timesheet['employee']
          });
          self.$el.find(`tr[data-detail_objectid="${tss_detail_uid}"]`).find(
            `td[data-ele="employee_code"] div`).html(slt_obj?.employee_no || '');

          // unit_ele[0].selectize.clear();
          // unit_ele[0].selectize.clearOptions();

          // unit_ele[0].selectize.load(function (callback) {
          //   self.load_ts_attendance_status('', callback);
          // });

          // let unit_uid = slt_obj["unit_uid"];
          // if (!!unit_uid) {
          //   unit_ele[0].selectize.addOption({
          //     id: unit_uid,
          //     unit_id: slt_obj?.unit?.unit_id,
          //     unit_name: slt_obj?.unit?.unit_name
          //   })
          //   unit_ele[0].selectize.setValue(unit_uid);
          // }
          // quantity_ele.focus();
        },
        onItemRemove: function () {
          self.temp_timesheet['employee_id'] = null;
          self.temp_timesheet['employee_code'] = null;
          self.temp_timesheet['employee_name'] = null;
          self.temp_timesheet['employee_name_for_search'] = null;
          self.temp_timesheet['employee'] = null;
          self.process_ts_details(tss_detail_uid,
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

    load_ts_attendance_status: function (query = '', callback, tss_detail_uid = null) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      if (!!self.temp_timesheet['employee_uid']) {
        arr_filters.push({ 'from_employee_uid': { '$eq': self.temp_timesheet['employee_uid'] } });
      }

      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      let ajax_url = (self.getApp().serviceIvtURL || "") + self.urlV3Prefix +
        "catalogs/ivt_unit_conversion?results_per_page=10&active=1" + extra_params +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: ajax_url, type: "GET",
        dataType: "json",
        success: function (response) {
          let selectize_options = [];
          for (let i = 0; i < response.objects.length; i++) {
            if (!!response.objects[i]?.from_unit_uid) {
              let obj = {
                "id": response.objects[i]?.from_unit_uid,
                "unit_id": response.objects[i]?.from_unit?.unit_id,
                "unit_name": response.objects[i]?.from_unit?.unit_name
              };
              let base_obj = {
                "id": response.objects[i]?.to_unit_uid,
                "unit_id": response.objects[i]?.to_unit?.unit_id,
                "unit_name": response.objects[i]?.to_unit?.unit_name
              };
              selectize_options.push(obj);
              selectize_options.push(base_obj);
            }
          }
          console.log("selectize_options", selectize_options);
          callback(selectize_options);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_ts_attendance_status: function (tss_detail_uid = null) {
      var self = this;
      if (!tss_detail_uid) { return false; }
      let { employee_ele, unit_ele, quantity_ele } = self.get_input_element(tss_detail_uid);
      if (!employee_ele || !unit_ele) { return false; }
      var count = 0;
      var $select = unit_ele.selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "unit_name",
        searchField: ["unit_name", "unit_id"],
        preload: true,
        placeholder: 'Chọn đơn vị tính....',
        selectOnTab: true,

        load: function (query, callback) {
          self.load_ts_attendance_status(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.unit_id) { text = text + item.unit_id + ' - '; }
            if (!!item.unit_name) { text = text + item.unit_name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.unit_id) { text = text + item.unit_id + ' - '; }
            if (!!item.unit_name) { text = text + item.unit_name; }
            return '<div><span class="px-0" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = unit_ele[0].selectize.options[value];
          // delete slt_obj["$order"];
          self.temp_timesheet['unit_uid'] = value;
          self.temp_timesheet['unit'] = {
            unit_id: slt_obj?.unit_id,
            unit_name: slt_obj?.unit_name,
          }
          self.process_ts_details(tss_detail_uid, {
            "unit_uid": value,
            "unit": {
              "unit_id": slt_obj?.unit_id,
              "unit_name": slt_obj?.unit_name
            }
          });
          // self.$el.find('#ivt_qty').focus().select();
        },
        onItemRemove: function () {
          self.temp_timesheet['unit_uid'] = null;
          self.temp_timesheet['unit'] = null;
          self.process_ts_details(tss_detail_uid,
            { "unit_uid": null, "unit": null });
        }
      });
    },

    render_timesheets: function (data = {}, start_time = 21) {
      var self = this;

      self.$el.find(self.container_id).html('');
      let the_year = self.$el.find("#sheet_year").val();
      let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      let the_day = self.model.get("sheet_day");
      console.log("render_timesheets=============", the_year, the_month, the_day);

      if (!self.timesheets_data || self.timesheets_data.length == 0) {
        self.$el.find(self.container_id).html($(no_records_found).html(
          self.getApp().translate("no_records_found")));
        return false;
      }
      if (!the_year || !the_month) { return false; }
      let days_html = '';
      let count_days = new Date(the_year, the_month, 0).getDate();
      console.log("count_days==========================", count_days);

      for (let index = 1; index <= count_days; index++) {
        let weekday = new Date(the_year, the_month, index).getDay();
        let weekday_str = 'T' + (weekday + 1);

        if (weekday == the_day) { weekday_str = 'CN'; }

        days_html = days_html + `<th class="text-center" colspan="1" style="width: 60px;">
                <div>${index}/${the_month + 1}</div><div>${weekday_str}</div></th>`;
      }
      let table_html = `<table class="table table-timesheet border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1" style="width: 40px;">#</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Mã số</th>
                        <th class="text-center" colspan="1" style="width: 250px;">Họ tên</th>    
                        <th class="text-center" colspan="1" style="width: 200px;">Phòng</th>                     
                        <th class="text-center" colspan="1" style="width: 60px;"> &#8721; </th>
                        ${days_html}
                        <th class="text-center" colspan="1" style="width: 120px;">Ngày công</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Nghỉ phép</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Không phép</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Công CN</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Công lễ</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Tổng công</th>
                    </tr>
                </thead>
                <tbody>

                </tbody>
            </table>`;
      self.$el.find(self.container_id).html(table_html);

      let stt = 0;
      self.timesheets_data.forEach((detail_object, index) => {
        let detail_ts_html = self.gen_employee_row(detail_object, { stt: stt, days: count_days });
        let trow_ = $(detail_ts_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
        self.$el.find(self.container_id).find('table tbody').append(trow_);
        stt = stt + 1;
      });
      let add_button_html = `<div class="bottom-sticky-container">
          <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 my-2 btn-addtimesheet"
              btn-name="addtimesheet"><i class="fas fa-solid fa-circle-plus mr-2"></i>   
          <span class="text-dark">${self.getApp().translate("add")}</span></button></div>`;

      self.$el.find(self.container_id).append(add_button_html);

      self.$el.find(self.container_id).find('table tbody tr').unbind("click").bind("click", function (event) {
        event.stopPropagation();
        let this1 = this;

        self.temp_timesheet = {};
        self.render_timesheets();
        let detail_object_id = this1.dataset.detail_objectid;
        self.$el.find('tr').removeClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).addClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).attr("data-currinput", "1");
        self.gen_input_element(detail_object_id);
      });

      // self.$el.find(self.container_id).find('table tbody span[data-act="delete"]').unbind("click").bind("click", function (event) {
      //     event.stopPropagation();
      //     var this_ = this;
      //     let message_ = `<div style="text-align:center" class="trash" data-class="confirm_dialog">
      //       <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Xác nhận</p>
      //       <div style="text-align: center; font-size: 1.5rem;">
      //       <div class="mt-2">Bạn có chắc chắn muốn xóa?</div>
      //       </div>
      //   </div>`;
      //     gonrin.dialog.confirm(message_, function (result) {
      //         if (result) {
      //             let detail_object_id = this_.dataset.detail_objectid;
      //             self.$el.find(this_).closest('tr').remove();
      //             let message_delete = 'Xoá chi tiết hàng hóa thành công: ';
      //             for (let i = 0, len = self.timesheets_data.length; i < len; i++) {
      //                 if (self.timesheets_data[i]?.id === detail_object_id) {
      //                     message_delete = message_delete + (self.timesheets_data[i]["item"]["employee_name"] ?? '');
      //                     self.timesheets_data.splice(i, 1);
      //                     i--;
      //                 }
      //             }
      //             self.getApp().notify({ message: message_delete }, { type: "warning" });
      //         }
      //     });
      //     if (window.matchMedia('(max-width: 576px)').matches) {
      //         $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
      //     } else {
      //         $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
      //     }
      // });

      self.$el.find(`[btn-name="addtimesheet"]`).unbind("click").bind("click", function () {
        console.log(`addtimesheet==============================================`);
        self.add_detail_element();
      });
    },
    gen_employee_row: function (ts_data = {}, extra_data = { days: 30 }) {
      var self = this;
      let days_html = '';
      let the_year = self.$el.find("#sheet_year").val();
      let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      if (!the_year || !the_month) { return false; }
      for (let index = 1; index <= extra_data.days; index++) {
        let col_key = 'd' + `${index < 10 ? "0" + index : index}`;
        let weekday = new Date(the_year, the_month, index).getDay();
        let background_color = 'background-color: #f7f9fb;';
        if (weekday == 6) { background_color = 'background-color: #98ff982c;'; }
        if (weekday == 0) { background_color = 'background-color: #ff86772c;'; }
        days_html = days_html + `<td class="text-center" colspan="1" data-key="attendance" 
            data-ele="${col_key}" style="width: 40px; ${background_color}">
            <div class="td-text-center ${col_key}">${ts_data[col_key]?.value ?? ''}</div></td>`;
      }
      let row_html = `<tr class="" data-weekday="1" data-detail_objectid="${ts_data?.id ?? ''}" 
                data-employeeid="${ts_data?.employee_id ?? ''}">
                <td class="text-center" colspan="1" style="width: 40px;">
                    <div class="td-text-center">${(extra_data?.stt + 1) ?? 1}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="employee_code">
                    <div class="td-text-center">${ts_data?.employee_code ?? ''}</div></td>
                <td class="" colspan="1" style="width: 250px;" data-ele="employee">
                    <div class="td-text-center">${ts_data?.employee_name ?? ''}</div></td>  
                <td class="px-75" colspan="1" style="width: 200px;" data-ele="department_name">
                    <div class="td-text-center">${ts_data?.department?.name ?? ''}</div></td>                       
                <td class="text-center" colspan="1" style="width: 60px;"><div class="td-text-center">
                <div type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                <i class="fas fa-solid fa-circle-plus"></i></div></div></td>
                    ${days_html}
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="work_days">
                    <div class="text-right">${ts_data?.work_days ?? '0'}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="annual_leave">
                    <div class="text-right">${ts_data?.annual_leave ?? '0'}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="unpaid_leave">
                    <div class="text-right">${ts_data?.unpaid_leave ?? '0'}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="weekend_work">
                    <div class="text-right">${ts_data?.weekend_work ?? '0'}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="public_holiday">
                    <div class="text-right">${ts_data?.public_holiday ?? '0'}</div></td>
                <td class="text-center" colspan="1" style="width: 120px;" data-ele="total_workdays">
                    <div class="text-right">${ts_data?.total_workdays ?? '0'}</div></td>
            </tr>`;
      return row_html;
      // self.$el.find(self.container_id).find('table tbody').append(row_html);
    },
    add_detail_element: function () {
      let ts_uid = gonrin.uuid();
      this.timesheets_data.push({ "id": ts_uid });
      this.render_timesheets();
      this.gen_input_element(ts_uid)
    },
    gen_input_element: function (detail_objectid = null) {
      const self = this;
      console.log("detail_objectid============", detail_objectid);
      let list_num_element = self.elements_input_number;
      let list_text_element = self.elements_input_text;
      let list_element = [...list_num_element, ...list_text_element];
      let detail_object = {};
      let tss_detail_uid = detail_objectid;
      self.timesheets_data.forEach(element => {
        if (element?.id == tss_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }

      let employee_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="employee"]`);
      // let unit_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
      //     `td[data-ele="unit"]`);
      // let quantity_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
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

      // self.selectize_ts_attendance_status(detail_objectid);
      self.selectize_ts_employee(detail_objectid);

      employee_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      // unit_ele.unbind("click").bind("click", function (event) {
      //     event.stopPropagation();
      // });
      // quantity_ele.unbind("click").bind("click", function (event) {
      //     event.stopPropagation();
      // });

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
        for (let i = 0; i < self.timesheets_data.length; i++) {
          if (self.timesheets_data[i].id != detail_objectid) { continue; }
          if (!self.timesheets_data[i + 1]) { break; }
          next_detail_uid = self.timesheets_data[i + 1].id;
        }
        self.temp_timesheet = {};
        self.render_timesheets();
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
      if (!detail_objectid) { return { "employee_ele": null, "unit_ele": null, "quantity_ele": null }; }

      let employee_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="employee"] div`);
      let unit_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="unit"] div`);
      let quantity_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="ivt_qty"] input`);
      // return [employee_ele, unit_ele, quantity_ele];
      return { "employee_ele": employee_ele, "unit_ele": unit_ele, "quantity_ele": quantity_ele };
    },
    process_ts_details: function (tss_detail_uid = null, object_data = {}) {
      const self = this;
      if (!tss_detail_uid) { return false; }
      console.log("process_ts_details", tss_detail_uid, object_data);

      let process_modify = false;
      self.timesheets_data.forEach(element => {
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
        self.timesheets_data.push({ ...{ "id": tss_detail_uid, ...object_data } })
      }
      // self.calculate_net_amount();
      return true;
    },
    check_hang_hoa_modify_tontai: function (detail_id = null, employee_id = null, unit_uid = null) {
      if (!employee_id) {
        return true;
      }
      let ret_val = false;
      this.timesheets_data.forEach(element => {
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
