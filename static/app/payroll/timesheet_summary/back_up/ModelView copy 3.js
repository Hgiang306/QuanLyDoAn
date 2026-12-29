define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/TimesheetSummarySchema.json");
  var Helper = require("app/common/Helper");

  var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
  var emps = require('json!app/payroll/timesheet_summary/emps.json');

  // var attendance_status = require("json!app/constant/attendance_status.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "timesheet_summary",
    container: `#timesheet_container`,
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
            { text: "Active", value: 1 },
            { text: "Lock", value: 0 },
          ]
        },
      ],
    },
    // tools: [
    //   {
    //     name: "defaultgr",
    //     type: "group",
    //     groupClass: "toolbar-group",
    //     buttons: [
    //       {
    //         name: "back",
    //         type: "button",
    //         buttonClass: "btn btn-default btn-sm waves-effect waves-light",
    //         label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Back"),
    //         command: function () {
    //           var self = this;
    //           self.getApp().getRouter().navigate(self.collectionName + "/collection");
    //         },
    //       },
    //       {
    //         name: "save",
    //         type: "button",
    //         buttonClass: "btn btn-success btn-sm waves-effect waves-light",
    //         label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
    //         command: function () {
    //           var self = this;
    //           self.saveModel();
    //         },
    //         visible: function () {
    //           return true;
    //         },
    //       },
    //       {
    //         name: "delete",
    //         type: "button",
    //         buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
    //         label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
    //         command: function () {
    //           var self = this;
    //           gonrin.dialog.confirm(
    //             gonrinApp().translate("confirm_delete"),
    //             function (result) {
    //               if (result) {
    //                 self.model.destroy({
    //                   success: function (model, response) {
    //                     self.getApp().notify(
    //                       {
    //                         message: "Successfully",
    //                       },
    //                       { type: "success" }
    //                     );
    //                     self.getApp().getRouter().navigate(self.collectionName + "/collection");
    //                   },
    //                   error: function (model, xhr, options) {
    //                     self.getApp().notify("Xoá dữ liệu không thành công!");
    //                   },
    //                 });
    //               }
    //             }
    //           );

    //           return;
    //         },
    //         visible: function () {
    //           // return false;
    //           return !!this.getApp().getRouter().getParam("id");
    //         },
    //       },
    //       {
    //         name: "`timesheet_detail`",
    //         type: "button",
    //         buttonClass: "btn btn-dark btn-sm waves-effect waves-light ms-5",
    //         label: '<i class="fas fa-solid fa-table-list"></i> ' + gonrinApp().translate("Details"),
    //         command: function () {
    //           const self = this;
    //           //  data-container
    //           // infomation
    //           // self.getApp().getRouter().navigate("checkinout/list_detail");
    //           // return true;
    //         },
    //         visible: function () {
    //           // return false;
    //           return !!this.getApp().getRouter().getParam("id");
    //         },
    //       },
    //     ],
    //   },
    // ],
    render: function () {
      var self = this;

      self.container = `#timesheet_container`;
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

      // self.$el.find('#sheet_month').combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: month_of_year_lst
      // });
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

      self.$el.find(`[btn-name="timesheet_detail"]`).unbind("click").bind("click", function () {        
        self.$el.find(`[data-controlcontainer="timesheet_container"]`).prop('checked', true).change();
        self.$el.find(`[data-controlcontainer="infomation_container"]`).prop('checked', false).change();
      });
    },
    set_default: function () {
      const self = this;

      const day_now = new Date();
      let curr_year = day_now.getFullYear();
      let curr_month = day_now.getMonth();
      // let curr_day = day_now.getDate();
      console.log("curr_date=====================", curr_year, curr_month, curr_day);

      self.$el.find("#sheet_year").val(curr_year).change();
      self.$el.find("#sheet_month").data("gonrin").setValue((curr_month + 1));
      // self.$el.find("#sheet_day").val(curr_day).change();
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
      let the_year = self.$el.find("#sheet_year").val();
      let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;

      if (!the_year || !the_month) { return false; }
      let days_html = '';
      let count_days = new Date(the_year, the_month, 0).getDate();
      for (let index = 1; index <= count_days; index++) {
        let weekday = new Date(the_year, the_month, index).getDay();
        let weekday_str = 'T' + (weekday + 1);

        if (weekday == 0) { weekday_str = 'CN'; }

        days_html = days_html + `<th class="text-center" colspan="1" style="width: 60px;">
                <div>${index}/${the_month + 1}</div><div>${weekday_str}</div></th>`;
      }
      let table_html = `<table class="table table-timesheet border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1" style="width: 40px;">#</th>
                        <th class="text-center" colspan="1" style="width: 120px;">Mã số</th>
                        <th class="text-center" colspan="1" style="width: 300px;">Họ tên</th>                        
                        <th class="text-center" colspan="1" style="width: 60px;"> &#8721; </th>
                        ${days_html}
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
        self.render_employee_row(element, { stt: index, days: count_days });
      });
    },
    render_employee_row: function (employee_data = {}, extra_data = { days: 30 }) {
      var self = this;
      let days_html = '';
      let the_year = self.$el.find("#sheet_year").val();
      let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
      if (!the_year || !the_month) { return false; }
      for (let index = 1; index <= extra_data.days; index++) {
        let weekday = new Date(the_year, the_month, index).getDay();
        let background_color = 'background-color: #f0f8ff;';
        if (weekday == 6) { background_color = 'background-color: #0bfa0b2c;'; }
        if (weekday == 0) { background_color = 'background-color: #fa270b2c;'; }
        days_html = days_html +
          `<td class="text-center" colspan="1" style="width: 40px; ${background_color}">
                    <div class="d${index}" data-key="d${index}" >${employee_data[`d${index}`] ?? ''}</div></td>`;
      }
      let row_html = `<tr class="" data-weekday="1" data-sheetid="${employee_data?.id ?? ''}" 
                data-employeeid="${employee_data?.employee_id ?? ''}">
                <td class="text-center" colspan="1" style="width: 40px;">${(extra_data?.stt + 1) ?? 1}</td>
                <td class="text-center" colspan="1" style="width: 120px;">${employee_data?.employee_code ?? ''}</td>
                <td class="px-75" colspan="1" style="width: 300px;">${employee_data?.employee_name ?? ''}</td>                        
                <td class="text-center" colspan="1" style="width: 60px;">
                <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                <i class="fas fa-solid fa-circle-plus"></i></button></td>
                ${days_html}
                <td class="text-center" colspan="1" style="width: 120px;">Ngày công</td>
                <td class="text-center" colspan="1" style="width: 120px;">Không phép</td>
                <td class="text-center" colspan="1" style="width: 120px;">Công CN</td>
                <td class="text-center" colspan="1" style="width: 120px;">Công lễ</td>
                <td class="text-center" colspan="1" style="width: 120px;">Tổng công</td>
            </tr>`;

      self.$el.find(self.container).find('table tbody').append(row_html);

    },


  });
});
