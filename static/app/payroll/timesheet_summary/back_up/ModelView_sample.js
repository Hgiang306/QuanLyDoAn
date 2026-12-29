define(function (require) {
  "use strict";
  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');

  var template = require("text!./tpl/model.html");
  var schema = require("json!ivtschema/IvtStockTakingSchema.json");
  var Helper = require("ivtapp/common/Helper");
  var printtemplate = require('text!./tpl/print_document_tpl.html');

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    urlV3Prefix: "/api/v3/",
    onInit: true,
    collectionName: "services/stocktaking",
    path_collection_name: "services/stocktaking",
    action_type: "manual",
    action_status: 1,
    default_create_data: { "status": 1, "st_details": [] },
    tools: [],
    containner_item: "#dependent-detail-container",
    // pathCheck: "kiemtra_tontai/",
    table_id: "#dependent-detail-container",
    inited_supplier: false,
    elements_input_number: ["ivt_qty", "wh_qty", "ivt_value", "wh_value"],
    elements_input_text: ["action", "reason"],
    last_tab_ele: "wh_value",

    tools: [],
    uiControl: {},
    render: function () {
      var self = this;

      self.temp_ivt_st_detail = {};
      self.check_tontai_flag = false;
      self.model_objects = [];
      self.inited_supplier = false;

      self.action_type = "manual";
      self.action_status = 1;
      self.put_action_type = "status_update";

      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        let ajax_type = "GET";
        let ajax_url = self.getApp().serviceIvtURL + self.urlPrefix + self.path_collection_name + "?uid=" + model_id;
        $.ajax({
          url: ajax_url, type: ajax_type,
          dataType: "json",
          beforeSend: function () {
            self.getApp().showloading();
          },
          success: function (response) {
            console.log("response=============================================", response);
            self.model.set(response.data);
            self.model_objects = self.model.get("st_details");
            self.applyBindings();
            self.registerEvents();
            self.$el.find("#btn_cancel").show();
            self.$el.find("#btn_confirm").show();
            self.$el.find('#btn_create').show();
            self.$el.find('#btn_print').show();
            self.$el.find("#gr_id").closest(".row-model-view").show();
          },
          error: function (xhr, status, error) {
            self.getApp().notify(
              { message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" }
            );
          },
          complete: function () {
            self.getApp().hideloading();
            self.check_tontai_flag = true;
          }
        });
      } else {
        self.$el.find("#btn_cancel").hide();
        self.$el.find("#btn_confirm").hide();
        self.set_default();
        self.applyBindings();
        self.registerEvents();
        self.check_tontai_flag = true;
      }
    },
    registerEvents: function () {
      var self = this;

      let model_id = this.getApp().getRouter().getParam("id");
      if (!!model_id) {
        self.$el.find("#gr_id").closest(".row-model-view").show();
      }
      let st_date_el = self.$el.find("#st_date");

      self.$el.find("#btn_save").unbind("click").bind("click", function () {
        self.action_type = "status_update";
        self.action_status = 1;
        self.saveModel();
      });
      self.$el.find('#btn_back').click(function () {
        self.getApp().getRouter().navigate(self.collectionName + "/collection");
      });

      self.$el.find("#btn_cancel").unbind("click").bind("click", function () {
        let message_ = `<div style="text-align:center" class="trash" data-class="confirm_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Xác nhận</p>
            <div style="text-align: center; font-size: 1.5rem;">
              <div class="mt-2">Bạn có chắc chắn muốn hủy đơn?</div>
            </div>
            <div class="mt-3">              
              <input type="text" id="cancel_description"  class="form-control">
            </div>
        </div>`;

        gonrin.dialog.confirm(message_, function (result) {
          if (result) {
            let cancel_description = self.$el.find('[data-class="confirm_dialog"]').find(
              "#cancel_description").val();
            self.action_type = "status_update";
            self.action_status = 2;
            self.model.set("description", cancel_description);
            self.saveModel();
          }
        });
        if (window.matchMedia('(max-width: 576px)').matches) {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
        } else {
          $(`[data-class="confirm_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
        }
      });

      self.$el.find("#btn_print").unbind("click").bind("click", function () {
        var data = self.model.toJSON();
        self.print_document(data)
      });

      self.selectize_warehouse();

      st_date_el.datepicker({
        classes: "", language: "vi",
        startDate: self.getApp().adpk_startDate_00(), dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("st_date", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("st_date")) {
        st_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("st_date")) * 1000))
      } else { st_date_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }

      self.register_detail_events();

      self.register_custom_events();
      self.register_additional_events();
    },

    register_custom_events: function () {
      var self = this;
      let model_id = this.getApp().getRouter().getParam("id");
      if (!!model_id) { self.$el.find('#referer_info').closest(".row-model-view").show(); };
      self.$el.find('#referer_info_title').html("Đơn đặt hàng");
      // self.selectize_supplier();
      // self.selectize_referer_info();

      let html1 = '';
      if (!!self.model.get('referer_info')) {
        for (let i = 0; i < self.model.get('referer_info').length; i++) {
          const element = self.model.get('referer_info')[i];
          html1 = html1 + `<div class="item mr-2" data-item-id="${element?.financial_paper_uid ?? ''}" 
            data-group="${element?.financial_paper_type ?? ''}">
            <span class="name">${element?.financial_paper_id ?? ''}</span>
          </div>`;
        }
      }
      if (!!html1) {
        html1 = `<div class="selectize-input items not-full has-options has-items">` + html1 + `</div>`;
        self.$el.find("#referer_info").html(html1);
      }
      self.$el.find("#referer_info").find(`[data-item-id]`).unbind("click").bind("click", function () {
        let doc_uid = this.getAttribute("data-item-id");
        let doc_type = this.getAttribute("data-group");
        // let doc_path = (self.getApp().serviceVmURL || "");
        // if (doc_type == "GR") {
        //   doc_path = doc_path + "#good-receipt/adjust/model?id=" + doc_uid;
        // } else if (doc_type == "GI") {
        //   doc_path = doc_path + "#good-issue/adjust/model?id=" + doc_uid;
        // }
        // window.open(doc_path, "_blank");
        if (doc_type == "GR") {
          self.getApp().getRouter().navigate("good-receipt/adjust/model?id=" + doc_uid);
        } else if (doc_type == "GI") {
          self.getApp().getRouter().navigate("good-issue/adjust/model?id=" + doc_uid);
        }
      });
    },
    register_additional_events: function () {
      return false;
    },

    set_default: function () {
      var self = this;
      self.model.set(self.default_create_data);
    },
    validate_data: function (save_model = true) {
      var self = this;
      let return_value = true;
      var keys = { "warehouse_uid": "Kho chứa", "st_date": "Thời gian kiểm kê" };
      let notify_value = '';
      self.$el.find('.is-valid').removeClass('is-valid');
      self.$el.find('.is-invalid').removeClass('is-invalid');
      let container_keys = ["supplier_uid", "warehouse_uid"];
      for (var i = 0; i < Object.keys(keys).length; i++) {
        var key = Object.keys(keys)[i];
        if (!self.model.get(key)) {
          notify_value = notify_value + keys[key] + ', ';
          self.$el.find('#' + key).addClass('is-invalid');
          if (container_keys.includes(key)) {
            self.$el.find('#' + key).parent().find('.form-control').addClass('is-invalid');
          }
          return_value = false;
        } else {
          self.$el.find('#' + key).addClass('is-valid');
        }
      }
      if (!!save_model && self.model.get("st_details").length == 0) {
        return_value = false;
        notify_value = notify_value + 'Danh sách hàng hóa ';
      }
      if (!return_value) {
        let response_text = "Xin mời điền " + notify_value;
        self.getApp().notify({ message: response_text }, { type: "warning" });
      }
      return return_value;
    },
    saveModel: function () {
      var self = this;

      self.details_normalization();
      if (!self.validate_data()) { return false; };

      let ajax_type = "POST";
      let model_id = this.getApp().getRouter().getParam("id");
      if (!!model_id) { ajax_type = 'PUT'; self.action_type = self.put_action_type; }
      let ajax_url = self.getApp().serviceIvtURL + self.urlPrefix + self.path_collection_name +
        "?action-type=" + self.action_type;
      let model_json = self.model.toJSON();
      model_json["status"] = self.action_status;
      $.ajax({
        url: ajax_url, type: ajax_type,
        data: JSON.stringify(model_json),
        dataType: "json",
        beforeSend: function () {
          self.getApp().showloading();
        },
        success: function (response) {
          let response_text = self.getApp().translate("save_successfully");
          self.getApp().notify({ message: response_text }, { type: "successful" });
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
        },
        error: function (xhr, status, error) {
          try {
            self.getApp().notify({ message: xhr.responseJSON.error.message }, { type: "danger" });
          } catch (err) {
            self.getApp().notify(
              { message: "Có lỗi xảy ra, vui lòng thử lại sau" }, { type: "danger" }
            );
          }
        },
        complete: function () {
          self.getApp().hideloading();
        }
      });
    },
    details_normalization: function () {
      const self = this;
      for (let i = 0; i < self.model_objects.length; i++) {
        if (!self.model_objects[i]?.id || !self.model_objects[i]?.item_uid || !self.model_objects[i]?.unit_uid) {
          self.model_objects.splice(i, 1);
          i--;
        }
        // ["ivt_qty", "wh_qty", "ivt_value", "wh_value", "gap_qty", "gap_value"],
        if (!self.model_objects[i]?.ivt_qty) { self.model_objects[i]["ivt_qty"] = 0 }
        if (!self.model_objects[i]?.wh_qty) { self.model_objects[i]["wh_qty"] = 0 }
        if (!self.model_objects[i]?.ivt_value) { self.model_objects[i]["ivt_value"] = 0 }
        if (!self.model_objects[i]?.wh_value) { self.model_objects[i]["wh_value"] = 0 }
        if (!self.model_objects[i]?.gap_qty) { self.model_objects[i]["gap_qty"] = 0 }
        if (!self.model_objects[i]?.gap_value) { self.model_objects[i]["gap_value"] = 0 }
      }
      self.model.set("st_details", self.model_objects);
    },

    load_warehouse: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'warehouse_type': { '$neq': 3 } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'warehouse_id': { '$likeI': query } },
            { 'warehouse_name_unsigned': { '$likeI': query } },
            { 'warehouse_name': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "warehouse_type", "direction": "asc" }, { "field": "created_at", "direction": "asc" }]
      };
      var url = (self.getApp().serviceIvtURL || "") + self.urlV3Prefix +
        "catalogs/ivt_warehouse?results_per_page=20" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
    selectize_warehouse: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#warehouse_uid").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "warehouse_name",
        searchField: ["warehouse_name", "warehouse_id"],
        preload: true,
        placeholder: 'Chọn kho ...',
        selectOnTab: true,
        load: function (query, callback) {
          let warehouse_uid = self.model.get('warehouse_uid'); // chua optimize
          if (count == 0 && !!self.model.get('warehouse')) {
            self.$el.find('#warehouse_uid')[0].selectize.addOption({
              id: warehouse_uid,
              warehouse_id: self.model.get('warehouse')?.warehouse_id,
              warehouse_name: self.model.get('warehouse')?.warehouse_name
            })
            self.$el.find('#warehouse_uid')[0].selectize.setValue(warehouse_uid);
            count += 1;
          }
          self.load_warehouse(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.warehouse_name ? '<span class="name">' + escape(item.warehouse_name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.warehouse_name ? `<div class=" float-left px-0" style="display:block ; 
              font-size: 16px;">` + item.warehouse_name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#warehouse_uid")[0].selectize.options[value];
          delete slt_obj["$order"];
          self.model.set({
            "warehouse_uid": value,
            "warehouse": slt_obj
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "warehouse_uid": null,
            "warehouse": null
          });
        }
      });
    },

    register_detail_events: function () {
      var self = this;

      // self.selectize_st_item();
      // self.selectize_st_unit();
      self.render_st_details();

      self.$el.find("#btn_add_item").unbind("click").bind("click", function () {
        self.add_detail_element();
      });

      // this.$el.find('#ivt_st_detail_id').val(gonrin.uuid());
      // self.$el.find("#btn_add_item").unbind("click").bind("click", function () {
      //   self.get_temp_ivt_st_detail();

      //   let modify_state = this.dataset.modify;
      //   if (modify_state == 1) {
      //     let modify_detail_state = self.modify_detail();
      //     if (!modify_detail_state) { return false; }
      //     this.dataset.modify = 0;
      //     this.innerHTML = '<i class="fas fa-plus mr-1"></i> Thêm';
      //     return false;
      //   }

      //   let return_value = true;
      //   let notify_val = '';
      //   let keys = { "item_uid": "Hàng hóa" };
      //   for (const key in keys) {
      //     if (Object.hasOwnProperty.call(keys, key)) {
      //       if (!self.temp_ivt_st_detail[key]) {
      //         notify_val = notify_val + keys[key] + ', ';
      //         return_value = false;
      //       }
      //     }
      //   }
      //   if (return_value) {
      //     if (self.check_hang_hoa_tontai(self.temp_ivt_st_detail['item_uid'])) {
      //       self.getApp().notify({ message: 'Hàng hóa đã tồn tại!' }, { type: "warning" });
      //       self.$el.find('#stocktaking_item_uid')[0].selectize.focus();
      //       return false;
      //     }
      //     self.model_objects.push(self.temp_ivt_st_detail);
      //     self.render_st_details();
      //     let message_modify = 'Thêm thành công chi tiết: ' +
      //       self.temp_ivt_st_detail['item']["item_name"];
      //     // if (!!self.temp_ivt_st_detail['unit']['unit_name']) {
      //     //     message_modify = message_modify + " " + self.temp_ivt_st_detail['unit']['unit_name'];
      //     // }
      //     self.getApp().notify({ message: message_modify }, { type: "info" });
      //     self.clear_temp_ivt_st_detail();
      //     self.$el.find('#stocktaking_item_uid')[0].selectize.focus();
      //   } else {
      //     self.getApp().notify({ message: 'Xin mời chọn ' + notify_val }, { type: "warning" });
      //   }
      // });
    },

    load_st_item: function (query = '', callback, st_detail_uid = null) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'item_type_no': { '$neq': "PRODUCT" } }
      ];

      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'item_id': { '$likeI': query } },
            { 'item_name': { '$likeI': query } }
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
      // if (!!self.model.get("supplier_uid")) {
      //   extra_params = extra_params + "&supplier_uid=" + self.model.get("supplier_uid");
      // }
      let ajax_url = (self.getApp().serviceIvtURL || "") + self.urlV3Prefix +
        "catalogs/ivt_item?results_per_page=10&active=1" + extra_params +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: ajax_url, type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_st_item: function (st_detail_uid = null) {
      var self = this;
      if (!st_detail_uid) { return false; }
      let { item_ele, unit_ele, quantity_ele } = self.get_input_element(st_detail_uid);
      if (!item_ele) { return false; }
      let item_uid = null, detail_object = {};
      self.model_objects.forEach(element => {
        if (element?.id == st_detail_uid) { item_uid = element.item_uid; detail_object = element; }
      });
      var count = 0;
      var $select = item_ele.selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "item_name",
        searchField: ["item_name", "item_id"],
        preload: true,
        placeholder: 'Chọn hàng hóa....',
        selectOnTab: true,

        load: function (query, callback) {
          if (count == 0 && !!item_uid) {
            item_ele[0].selectize.addOption({
              id: item_uid, item_id: detail_object?.item.item_id,
              item_name: detail_object?.item.item_name,
              unit_uid: detail_object?.unit_uid,
              unit: detail_object?.unit
            })
            item_ele[0].selectize.setValue(item_uid);
            count += 1;
          }
          self.load_st_item(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.item_id) { text = text + item.item_id + ' - '; }
            if (!!item.item_name) { text = text + item.item_name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.item_id) { text = text + item.item_id + ' - '; }
            if (!!item.item_name) { text = text + item.item_name; }
            return '<div><span class="px-0" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = item_ele[0].selectize.options[value];
          let check_hang_hoa_modify_tontai = self.check_hang_hoa_modify_tontai(st_detail_uid, value);
          if (check_hang_hoa_modify_tontai) {
            self.getApp().notify({
              message: `Hàng hóa (${slt_obj?.item?.item_name || ''}) 
              đã tồn tại!` }, { type: "warning" });
            item_ele[0].selectize.clear();
            item_ele[0].selectize.clearOptions();
            item_ele[0].selectize.load(function (callback) {
              self.load_st_item('', callback, st_detail_uid);
            });
            self.$el.find(`tr[data-detail_objectid="${st_detail_uid}"]`).find(
              `td[data-ele="item_id"] div`).html('');

            return false;
          }
          // delete slt_obj["$order"];
          self.temp_ivt_st_detail['item_uid'] = value;
          self.temp_ivt_st_detail['item'] = {
            item_id: slt_obj?.item_id,
            item_name: slt_obj?.item_name,
          }

          self.process_st_details(st_detail_uid, {
            "item_uid": value,
            "item": {
              "item_id": slt_obj?.item_id,
              "item_name": slt_obj?.item_name
            }
          });
          self.$el.find(`tr[data-detail_objectid="${st_detail_uid}"]`).find(
            `td[data-ele="item_id"] div`).html(slt_obj?.item_id || '');

          unit_ele[0].selectize.clear();
          unit_ele[0].selectize.clearOptions();

          unit_ele[0].selectize.load(function (callback) {
            self.load_st_unit('', callback);
          });

          let unit_uid = slt_obj["unit_uid"];
          if (!!unit_uid) {
            unit_ele[0].selectize.addOption({
              id: unit_uid,
              unit_id: slt_obj?.unit?.unit_id,
              unit_name: slt_obj?.unit?.unit_name
            })
            unit_ele[0].selectize.setValue(unit_uid);
          }
          quantity_ele.focus();
        },
        onItemRemove: function () {
          self.temp_ivt_st_detail['item_uid'] = null;
          self.temp_ivt_st_detail['item'] = null;
          self.process_st_details(st_detail_uid,
            { "item_uid": null, "item": null });

          unit_ele[0].selectize.clear();
          unit_ele[0].selectize.clearOptions();

          unit_ele[0].selectize.load(function (callback) {
            self.load_gr_unit('', callback, st_detail_uid);
          });
        },
        onInitialize: function () {
          item_ele[0].selectize.focus();
        },
      });
    },
    load_st_unit: function (query = '', callback, st_detail_uid = null) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      if (!!self.temp_ivt_st_detail['item_uid']) {
        arr_filters.push({ 'from_item_uid': { '$eq': self.temp_ivt_st_detail['item_uid'] } });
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
    selectize_st_unit: function (st_detail_uid = null) {
      var self = this;
      if (!st_detail_uid) { return false; }
      let { item_ele, unit_ele, quantity_ele } = self.get_input_element(st_detail_uid);
      if (!item_ele || !unit_ele) { return false; }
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
          self.load_st_unit(query, callback);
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
          self.temp_ivt_st_detail['unit_uid'] = value;
          self.temp_ivt_st_detail['unit'] = {
            unit_id: slt_obj?.unit_id,
            unit_name: slt_obj?.unit_name,
          }
          self.process_st_details(st_detail_uid, {
            "unit_uid": value,
            "unit": {
              "unit_id": slt_obj?.unit_id,
              "unit_name": slt_obj?.unit_name
            }
          });
          // self.$el.find('#ivt_qty').focus().select();
        },
        onItemRemove: function () {
          self.temp_ivt_st_detail['unit_uid'] = null;
          self.temp_ivt_st_detail['unit'] = null;
          self.process_st_details(st_detail_uid,
            { "unit_uid": null, "unit": null });
        }
      });
    },

    render_st_details: function () {
      var self = this;
      this.$el.find(this.table_id).find('table tbody').html('');
      this.$el.find(this.table_id).find('#no_res_grid').remove();
      let stt = 0;
      // let list_item_uid = [];

      self.model_objects.forEach(function (detail_object, index) {
        let detail_st_obj_html = self.gen_detail_html(stt, detail_object);
        // self.$el.find(self.table_id).find('table tbody').append(detail_st_obj_html);
        // let trow_ = $(detail_st_obj_html).data("row_data", detail_object);
        let trow_ = $(detail_st_obj_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
        self.$el.find(self.table_id).find('table tbody').append(trow_);
        stt = stt + 1;
      });

      if (self.model_objects.length == 0) {
        let html = `<div id="no_res_grid" class="alert alert-warning no-records-found" 
                  style="margin-top: 10px;">${self.getApp().translate("no_records_found")}</div>`
        self.$el.find(self.table_id).append(html);
      }
      self.$el.find(self.table_id).find('table tbody span[data-act="delete"]').unbind("click").bind("click", function (event) {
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
            for (let i = 0, len = self.model_objects.length; i < len; i++) {
              if (self.model_objects[i]?.id === detail_object_id) {
                message_delete = message_delete + (self.model_objects[i]["item"]["item_name"] ?? '');
                self.model_objects.splice(i, 1);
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
      self.$el.find(self.table_id).find('table tbody tr').unbind("click").bind("click", function (event) {
        event.stopPropagation();
        let this1 = this;

        self.temp_ivt_gr_detail = {};
        self.render_st_details();
        let detail_object_id = this1.dataset.detail_objectid;
        self.$el.find('tr').removeClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).addClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).attr("data-currinput", "1");
        // self.$el.find(this).closest('tr').addClass("bg_modify");
        // self.$el.find(this).closest('tr').attr("data-currinput", "1");
        self.gen_input_element(detail_object_id);
      });
    },
    gen_detail_html: function (index = null, detail_st_obj = {}) {
      var self = this;

      let detail_st_obj_html = `<tr class="align-middle" data-detail_objectid="${detail_st_obj?.id ?? ''}">
          <td class="text-center" colspan="1">${index + 1}</td>
          <td class="" colspan="1" data-ele="item_id">
              <div class="">
                  ${detail_st_obj?.item?.item_id ?? ''}
              </div>
          </td>
          <td class="" colspan="1" data-ele="item">
              <div class="">
                  ${detail_st_obj?.item?.item_name ?? ''}
              </div>
          </td>
          <td class="" colspan="1" data-ele="unit">
              <div class="text-center">
                  ${detail_st_obj?.unit?.unit_name ?? ''}
              </div>
          </td>  
          <td colspan="1" data-ele="ivt_qty">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.ivt_qty)}
              </div>
          </td>    
          <td colspan="1" data-ele="wh_qty">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.wh_qty)}
              </div>
          </td>             
          <td colspan="1" data-ele="gap_qty">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.gap_qty)}
              </div>
          </td>
          <td colspan="1" data-ele="ivt_value">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.ivt_value)}
              </div>
          </td>     
          <td colspan="1" data-ele="wh_value">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.wh_value)}
              </div>
          </td>                
          <td colspan="1" data-ele="gap_value">
              <div class="text-right">
                  ${self.getApp().format_number(detail_st_obj?.gap_value)}
              </div>
          </td>
          <td colspan="1" data-ele="action">
              <div class="text-right">
                  ${detail_st_obj?.action ?? ''}
              </div>
          </td>
          <td colspan="1" data-ele="reason">
              <div class="text-right">
                ${detail_st_obj?.reason ?? ''}
              </div>
          </td>
          <td class="text-center" colspan="1">
              <span style="color:red; font-size:1.5rem;" class="fas fi fa-trash hover-pointer hover-grow1" 
                  data-act="delete" data-detail_objectid="${detail_st_obj?.id ?? ''}"></span>
          </td>
      </tr>`;
      return detail_st_obj_html;
    },
    add_detail_element: function () {
      let st_uid = gonrin.uuid();
      this.model_objects.push({ "id": st_uid });
      this.render_st_details();
      this.gen_input_element(st_uid)
    },
    gen_input_element: function (detail_objectid = null) {
      const self = this;
      console.log("detail_objectid============", detail_objectid);
      let list_num_element = self.elements_input_number;
      let list_text_element = self.elements_input_text;
      let list_element = [...list_num_element, ...list_text_element];
      let detail_object = {};
      let st_detail_uid = detail_objectid;
      self.model_objects.forEach(element => {
        if (element?.id == st_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }
      // let data_row = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).data("row_data");
      let item_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="item"]`);
      let unit_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="unit"]`);
      let quantity_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="ivt_qty"]`);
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

      self.selectize_st_unit(detail_objectid);
      self.selectize_st_item(detail_objectid);

      item_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      unit_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      quantity_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });

      for (let i = 0; i < list_element.length; i++) {
        const element = list_element[i];
        input_ele[element].unbind("click").bind("click", function (event) {
          event.stopPropagation();
        });
        input_ele[element].find("input").off("change").on("change", function (event) {
          // let quantity_value = this.value;
          self.process_st_details(detail_objectid, { [element]: this.value });
        });
      }

      let tabPressed = false;
      self.$el.find(self.table_id).on("keydown", function (event) {
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = true; }
      });
      self.$el.find(self.table_id).on("keyup", function (event) {
        if (event.keyCode === 9) { tabPressed = false; }
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = false; }
        if (event.keyCode === 9 && event.shiftKey) { tabPressed = false; }
      });

      self.$el.find(`tr[data-detail_objectid="${detail_objectid}"] td[data-ele="${self.last_tab_ele}"] input`
      ).off("blur").on("blur", function (event) {
        if (!tabPressed) { return; }
        let next_detail_uid = null;
        for (let i = 0; i < self.model_objects.length; i++) {
          if (self.model_objects[i].id != detail_objectid) { continue; }
          if (!self.model_objects[i + 1]) { break; }
          next_detail_uid = self.model_objects[i + 1].id;
        }
        self.temp_ivt_gr_detail = {};
        self.render_st_details();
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
      if (!detail_objectid) { return { "item_ele": null, "unit_ele": null, "quantity_ele": null }; }

      let item_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="item"] div`);
      let unit_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="unit"] div`);
      let quantity_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="ivt_qty"] input`);
      // return [item_ele, unit_ele, quantity_ele];
      return { "item_ele": item_ele, "unit_ele": unit_ele, "quantity_ele": quantity_ele };
    },
    process_st_details: function (st_detail_uid = null, object_data = {}) {
      const self = this;
      if (!st_detail_uid) { return false; }
      console.log("process_st_details", st_detail_uid, object_data);

      let process_modify = false;
      self.model_objects.forEach(element => {
        if (element?.id == st_detail_uid) {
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
          console.log("process_st_details======================",
            element, ivt_qty_value, wh_qty_value, ivt_value_value, wh_value_value);


          self.$el.find(`tr[data-detail_objectid="${st_detail_uid}"]`).find(`td[data-ele="gap_qty"] div`
          ).html(self.getApp().format_number(element["gap_qty"]));
          self.$el.find(`tr[data-detail_objectid="${st_detail_uid}"]`).find(`td[data-ele="gap_value"] div`
          ).html(self.getApp().format_number(element["gap_value"]));
        }
      });
      if (!process_modify) {
        self.model_objects.push({ ...{ "id": st_detail_uid, ...object_data } })
      }
      // self.calculate_net_amount();
      return true;
    },
    check_hang_hoa_tontai: function (hang_hoa_id) {
      if (!hang_hoa_id) {
        return true;
      }
      let ret_val = false;
      this.model_objects.forEach(element => {
        if (element?.item_uid == hang_hoa_id) {
          ret_val = true;
        }
      });
      return ret_val;
    },
    check_hang_hoa_modify_tontai: function (detail_id = null, item_uid = null, unit_uid = null) {
      if (!item_uid) {
        return true;
      }
      let ret_val = false;
      this.model_objects.forEach(element => {
        if (element?.item_uid == item_uid) {
          ret_val = true;
          if (element?.id == detail_id) {
            ret_val = false;
          }
        }
      });
      return ret_val;
    },

    print_document: function (data) {
      console.log("data print_document", data);

      var self = this;
      var print = true;

      // if (!!data.net_amount) {
      //   data["net_amount"] = self.getApp().format_number(data?.net_amount);
      // }
      // var tongcongbangchu = null;
      // if ((data.deposit !== null) && (data.deposit > 0)) {
      //     console.log("data.deposit: ", data.deposit);

      //     tongcongbangchu = to_vietnamese('' + data.deposit);
      //     tongcongbangchu = tongcongbangchu.charAt(0).toUpperCase() + tongcongbangchu.slice(1);
      //     data["amount_text"] = tongcongbangchu + " đồng.";
      // }
      // if (!!data.deposit) {
      //     data.deposit = new Intl.NumberFormat('vi-VN').format(data.deposit);
      // }

      // if ((!!data.balance_info) && (!!data.balance_info.to_balance_value)) {
      //     data.to_balance_value = new Intl.NumberFormat('vi-VN').format(data.balance_info.to_balance_value);
      // }
      // console.log("self.getApp().isCordova: ", self.getApp().isCordova);

      data["st_details_tr"] = '';
      if (data["st_details"].length == 0) {
        data["st_details_tr"] = `<tr><td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</td>
            <td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
      }

      for (let i = 0; i < data["st_details"].length; i++) {
        const element = data["st_details"][i];
        data["st_details_tr"] += `<tr><td class="text-center">${i + 1}</td>
            <td>${element?.item?.item_name}</td>
            <td>${element?.item?.item_id}</td>
            <td class="text-center">${data?.warehouse?.warehouse_id}</td>
            <td class="text-right">${self.getApp().format_number(element?.ivt_qty)}</td>
            <td class="text-right">${self.getApp().format_number(element?.wh_qty)}</td>
            <td class="text-right">${self.getApp().format_number(element?.ivt_value)}</td>
            <td class="text-right">${self.getApp().format_number(element?.wh_value)}</td>
            <td class="text-right">${self.getApp().format_number(element?.gap_qty)}</td>
            <td class="text-right">${self.getApp().format_number(element?.gap_value)}</td>
            <td class="text-right">${element?.reason ?? ''}</td></tr>`;
      }


      if (self.getApp().isCordova) {
        var tpl = gonrin.template(printtemplate_sm);
        var content = tpl(data);

        $("#device_print_area").empty();
        $("#device_print_area").html(content);
        html2canvas($("#device_print_area").get(0)).then(function (canvas) {
          CanvasToBMP.toDataURL(canvas, function (uri) {
            var width = 600;
            var height = 750;
            var base64result = uri.split(',')[1];
            sunmiInnerPrinter.printBitmap(base64result, width, height);
          });
          $("#device_print_area").empty();
        });
      } else {
        var tpl = gonrin.template(printtemplate);
        var content = tpl(data);
        var mywindow = window.open('', 'PRINT', 'width=1024px');
        //var mywindow = window.open('', 'PRINT');
        mywindow.document.write('<html><head><title>' + document.title + '</title>');
        mywindow.document.write('<meta charset="UTF-8">');
        mywindow.document.write('</head><body class="print_form MM80">');
        mywindow.document.write(content);
        mywindow.document.write('</body></html>');
        mywindow.document.close(); // necessary for IE >= 10
        mywindow.focus(); // necessary for IE >= 10*/
        if (print) {
          $(mywindow).on("load", function () {
            // Handler when all assets (including images) are loaded
            mywindow.print();
            mywindow.close();
          });
        }
      }


      return true;
    },


    // appendHtml: function (index = null, detail_st_obj = {}) {
    //   var self = this;

    //   let detail_st_obj_html = `<tr class="align-middle" data-detail_objectid="${detail_st_obj?.item_name_uid ?? ''}">
    //           <td class="text-center" colspan="1">${index + 1}</td>
    //           <td class="" colspan="1">
    //               <div class="clearfix">
    //                   ${detail_st_obj?.item?.item_id ?? ''}
    //               </div>
    //           </td>
    //           <td class="" colspan="1">
    //               <div class="clearfix">
    //                   ${detail_st_obj?.item?.item_name ?? ''}
    //               </div>
    //           </td>
    //           <td class="" colspan="1">
    //               <div class="clearfix text-end">
    //                   ${detail_st_obj?.unit?.unit_name ?? ''}
    //               </div>
    //           </td>
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.ivt_qty)}
    //               </div>
    //           </td>    
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.wh_qty)}
    //               </div>
    //           </td>             
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.gap_qty)}
    //               </div>
    //           </td>
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.ivt_value)}
    //               </div>
    //           </td>     
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.wh_value)}
    //               </div>
    //           </td>                
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${self.getApp().format_number(detail_st_obj?.gap_value)}
    //               </div>
    //           </td>
    //           <td colspan="1">
    //               <div class="text-right">
    //                   ${detail_st_obj?.action ?? ''}
    //               </div>
    //           </td>
    //           <td colspan="1">
    //               <div class="text-right">
    //                 ${detail_st_obj?.reason ?? ''}
    //               </div>
    //           </td>
    //           <td class="text-center" colspan="1">
    //               <span style="color:red; font-size:1.5rem;" class="fas fi fa-trash hover-pointer hover-grow1" 
    //                   data-act="delete" data-detail_objectid="${detail_st_obj?.id ?? ''}"></span>
    //           </td>
    //       </tr>`;
    //   let trow_ = $(detail_st_obj_html).data("row_data", detail_st_obj);
    //   this.$el.find(this.table_id).find('table tbody').append(trow_);
    // },
    // check_hang_hoa_tontai: function (hang_hoa_id) {
    //   if (!hang_hoa_id) {
    //     return true;
    //   }
    //   let ret_val = false;
    //   this.model_objects.forEach(element => {
    //     if (element?.item_uid == hang_hoa_id) {
    //       ret_val = true;
    //     }
    //   });
    //   return ret_val;
    // },
    // check_hang_hoa_modify_tontai: function (detail_id, hang_hoa_id) {
    //   if (!hang_hoa_id) {
    //     return true;
    //   }
    //   let ret_val = false;
    //   this.model_objects.forEach(element => {
    //     if (element?.item_uid == hang_hoa_id) {
    //       ret_val = true;
    //       if (element?.id == detail_id) {
    //         ret_val = false;
    //       }
    //     }
    //   });
    //   return ret_val;
    // },
  });
});