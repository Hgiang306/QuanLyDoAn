define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/model.html");
  var schema = require("json!schema/SalarySchema.json");
  var Helper = require("app/common/Helper");
  let no_records_found = require('text!app/common/notification_content/no_records_found.html');

  let update_adjustments = false;

  var adjustment_type_arr = require("json!app/constant/adjustment_type.json");
  var is_active_bol_arr = require("json!app/constant/is_active_bol.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "salary",
    container_id: `#adjustment_container`,
    adjustments_data: [],
    elements_input_number: ["type", "active"],
    elements_input_text: ["name", "code", "value", "note"],
    last_tab_ele: "active",
    uiControl: {
      fields: [
        {
          field: "active", textField: "text",
          uicontrol: "combobox", valueField: "value",
          dataSource: is_active_bol_arr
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
              self
                .getApp()
                .getRouter()
                .navigate(self.collectionName + "/collection");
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
    initialize: function () {
      this.adjustments_data = [];
      this.container_id = `#adjustment_container`;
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
            self.register_additional_events();
          },
          error: function () {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." },
              { type: "danger" }
            );
          },
        });
      } else {
        self.registerEvents();
        self.applyBindings();
      }
    },
    saveModel: function () {
      var self = this;
      self.details_normalization();
      if (!self.validate_data()) { return false; };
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
    details_normalization: function () {
      const self = this;
      if (!update_adjustments) { self.model.unset("adjustments"); return false; }
      for (let i = 0; i < self.adjustments_data.length; i++) {
        if (!self.adjustments_data[i]?.id || !self.adjustments_data[i]?.employee_id) {
          self.adjustments_data.splice(i, 1);
          i--;
        }
        // ["work_days", "annual_leave", "unpaid_leave", "weekend_work", "public_holiday", "total_workdays"]
        for (let i = 0; i < self.elements_input_number.length; i++) {
          const element = self.elements_input_number[i];
          if (!self.adjustments_data[i][element]) { self.adjustments_data[i][element] = 0 }
        }
      }
      self.model.set("adjustments", self.adjustments_data);
    },
    validate_data: function () {
      const self = this;
      return true;
    },
    registerEvents: function () {
      const self = this;
      self.selectize_employee();
    },

    register_additional_events: function () {
      const self = this;
      self.$el.find(`[data-container="adjustment_container"]`).show();
      self.adjustments_data = self.model.get("adjustments");
      self.render_adjustments();

      self.$el.find('#btn_add_adjustment').unbind("click").bind("click", function () {
        self.add_detail_element();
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
              employee_no: select_obj?.employee_no,
            });
            self.$el.find("#employee_id")[0].selectize.setValue(select_val);
          }
          self.load_employee(query, callback);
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

    render_adjustments: function (data = {}, start_time = 21) {
      const self = this;

      self.$el.find(self.container_id).html('');
      if (!self.adjustments_data || self.adjustments_data.length == 0) {
        self.$el.find(self.container_id).html($(no_records_found).html(
          self.getApp().translate("no_records_found")));
        return false;
      }
      self.$el.find(`#btn_add_adjustment`).hide();

      let table_html = `<table class="table table-timesheet border mb-0">
              <thead class="table-light fw-semibold">
                  <tr class="align-middle">
                      <th class="text-center" colspan="1" style="width: 40px;">#</th>
                      <th class="text-center" colspan="1" style="width: 120px;">Code</th>
                      <th class="text-center" colspan="1" style="width: 250px;">Name</th>    
                      <th class="text-center" colspan="1" style="width: 60px;">Type</th>                     
                      <th class="text-center" colspan="1" style="width: 100px;">Value</th>                  
                      <th class="text-center" colspan="1" style="width: 150px;">Note</th>                 
                      <th class="text-center" colspan="1" style="width: 100px;">Active</th>
                      <th class="th-common" style="width: 60px;"><div class="text-center">#</div></th>
                  </tr>
              </thead>
              <tbody>
              </tbody>
          </table>`;
      self.$el.find(self.container_id).html(table_html);

      let stt = 0;
      self.adjustments_data.forEach((detail_object, index) => {
        let detail_ts_html = self.gen_adjustment_row(detail_object, { stt: stt });
        let trow_ = $(detail_ts_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
        self.$el.find(self.container_id).find('table tbody').append(trow_);
        stt = stt + 1;
      });
      let add_button_html = `<div class="bottom-sticky-container">
          <button type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 my-2 btn-addtimesheet"
              btn-name="addadjustment"><i class="fas fa-solid fa-circle-plus mr-2"></i>   
          <span class="text-dark">${self.getApp().translate("add")}</span></button></div>`;

      self.$el.find(self.container_id).append(add_button_html);

      self.$el.find(self.container_id).find('table tbody tr').unbind("click").bind("click", function (event) {
        event.stopPropagation();
        let this1 = this;

        self.temp_adjustment = {};
        self.render_adjustments();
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
            let message_delete = 'Xoá chi tiết thành công: ';
            for (let i = 0, len = self.adjustments_data.length; i < len; i++) {
              if (self.adjustments_data[i]?.id === detail_object_id) {
                message_delete = message_delete + (self.adjustments_data[i]?.employee?.name ?? '');
                self.adjustments_data.splice(i, 1);
                i--;
              }
            }
            self.getApp().notify({ message: message_delete }, { type: "warning" });
            console.log("self.adjustments_data===", self.adjustments_data);

          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }
      });

      self.$el.find(`[btn-name="addadjustment"]`).unbind("click").bind("click", function () {
        self.add_detail_element();
      });
    },
    gen_adjustment_row: function (adj_data = {}, extra_data = { days: 30 }) {
      const self = this;
      let adjustment_type = '-';
      for (let i = 0; i < adjustment_type_arr.length; i++) {
        if (adjustment_type_arr[i].value == adj_data.type) {
          adjustment_type = adjustment_type_arr[i].text;
        }
      }
      let row_html = `<tr class="" data-weekday="1" data-detail_objectid="${adj_data?.id ?? ''}" 
            data-employeeid="${adj_data?.employee_id ?? ''}">
            <td class="text-center" colspan="1" style="width: 40px;">
                <div class="td-text-center">${(extra_data?.stt + 1) ?? 1}</div></td>
            <td class="text-center" colspan="1" style="width: 120px;" data-ele="code">
                <div class="td-text-center" data-role="selectize">${adj_data?.code ?? ''}</div></td>
            <td class="" colspan="1" style="width: 250px;" data-ele="name">
                <div class="td-text-center">${adj_data?.name ?? ''}</div></td>  
            <td class="px-75" colspan="1" style="width: 200px;" data-ele="type">
                <div class="td-text-center">${adjustment_type}</div></td>    
            <td class="text-center" colspan="1" style="width: 120px;" data-ele="value">
                <div class="text-right">${gonrinApp().format_number(adj_data?.value) ?? '0'}</div></td>                
            <td class="text-center" colspan="1" style="width: 120px;" data-ele="note">
                <div class="text-right">${adj_data?.note ?? ''}</div></td>
            <td class="text-center" colspan="1" style="width: 120px;" data-ele="active">
                <div class="text-right">${adj_data?.active ?? '1'}</div></td>         
            <td class="text-center" colspan="1" style="width: 60px;">
                <div class="td-text-center" data-act="delete" data-detail_objectid="${adj_data?.id ?? ''}">
                <div type="button" class="btn btn-default btn-sm text-danger pb-0 pt-1 px-1 btn-table">
                <span class="fas fa-solid fa-trash hover-pointer hover-grow1"></span></div></div></td>
        </tr>`;
      return row_html;
    },
    add_detail_element: function () {
      let ts_uid = gonrin.uuid();
      this.adjustments_data.push({ "id": ts_uid });
      this.render_adjustments();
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
      self.adjustments_data.forEach(element => {
        if (element?.id == tss_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }

      // let employee_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
      //   `td[data-ele="employee"]`);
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

      // self.selectize_ts_attendance_status(detail_objectid);
      // self.selectize_ts_employee(detail_objectid);

      // employee_ele.unbind("click").bind("click", function (event) {
      //   event.stopPropagation();
      // });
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
          self.process_adjustment(detail_objectid, { [element]: this.value });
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
        for (let i = 0; i < self.adjustments_data.length; i++) {
          if (self.adjustments_data[i].id != detail_objectid) { continue; }
          if (!self.adjustments_data[i + 1]) { break; }
          next_detail_uid = self.adjustments_data[i + 1].id;
        }
        self.temp_adjustment = {};
        self.render_adjustments();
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
      let attendances_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-key="attendance"]`);
      let work_days_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="ivt_qty"] input`);
      // return [employee_ele, attendances_ele, work_days_ele];
      return { "employee_ele": employee_ele, "attendances_ele": attendances_ele, "work_days_ele": work_days_ele };
    },
    process_adjustment: function (tss_detail_uid = null, object_data = {}) {
      const self = this;
      if (!tss_detail_uid) { return false; }
      console.log("process_adjustment", tss_detail_uid, object_data);

      let process_modify = false;
      self.adjustments_data.forEach(element => {
        if (element?.id == tss_detail_uid) {
          process_modify = true;
          for (const key in object_data) {
            if (Object.prototype.hasOwnProperty.call(object_data, key)) {
              element[key] = object_data[key];
            }
          }

        }
      });
      console.log("elf.adjustments_data=============================", self.adjustments_data);

      if (!process_modify) {
        self.adjustments_data.push({ ...{ "id": tss_detail_uid, ...object_data } })
      }
      return true;
    },
    check_hang_hoa_modify_tontai: function (detail_id = null, employee_id = null, unit_uid = null) {
      if (!employee_id) {
        return true;
      }
      let ret_val = false;
      this.adjustments_data.forEach(element => {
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
