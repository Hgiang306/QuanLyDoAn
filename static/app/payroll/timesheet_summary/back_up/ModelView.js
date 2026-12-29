define(function (require) {
  "use strict";
  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');

  var template = require("text!./tpl/model.html");
  var schema = require("json!ivtschema/IvtGoodReceiptSchema.json");
  var Helper = require("ivtapp/common/Helper");
  var list_status_arr = require('json!ivtapp/constant/ivt_good_receipt.json');
  var printtemplate = require('text!./tpl/print_document_tpl.html');

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    urlV3Prefix: "/api/v3/",
    onInit: true,
    collectionName: "good-receipt/purchase",
    path_collection_name: "services/good-receipt",
    action_type: "manual",
    action_status: 3,
    quantity_update: true,
    default_create_data: { "status": 3, "gr_type": 1, "gr_details": [] },
    tools: [],
    // pathCheck: "kiemtra_tontai/",
    table_id: "#dependent-detail-container",
    inited_supplier: false,
    inited_referer_info: false,
    inited_item: false,

    tools: [],
    uiControl: {},
    render: function () {
      var self = this;

      self.temp_ivt_gr_detail = {};
      self.check_tontai_flag = false;
      self.model_objects = [];
      self.inited_supplier = false;
      self.inited_referer_info = false;

      self.action_type = "manual";
      self.action_status = 3;
      self.put_action_type = "status_update";
      self.inited_item = false;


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
            self.model_objects = self.model.get("gr_details");
            self.applyBindings();
            self.registerEvents();
            self.$el.find("#btn_cancel").show();
            self.$el.find("#btn_complete").show();
            self.$el.find('#btn_create').show();
            self.$el.find("#btn_print").show();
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
        self.$el.find("#btn_complete").hide();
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
      let gr_date_el = self.$el.find("#gr_date");

      // self.$el.find("#btn_save").unbind("click").bind("click", function () {
      //   self.action_type = "status_update";        
      //   self.quantity_update = true;
      //   self.action_status = 1;
      //   self.saveModel();
      // });
      self.$el.find('#btn_back').click(function () {
        self.getApp().getRouter().navigate(self.collectionName + "/collection");
      });

      self.$el.find("#btn_cancel").unbind("click").bind("click", function () {
        let message_ = `<div style="text-align:center" class="trash" data-class="confirm_dialog">
            <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Xác nhận</p>
            <div style="text-align: center; font-size: 1.5rem;">
              <div class="mt-2">Bạn có chắc chắn muốn hủy phiếu?</div>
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

      self.selectize_to_warehouse();

      gr_date_el.datepicker({
        classes: "", language: "vi",
        startDate: self.getApp().adpk_startDate_00(), dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("gr_date", timestamp);
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("gr_date")) {
        gr_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("gr_date")) * 1000))
      } else { gr_date_el.datepicker().data("datepicker").selectDate(new Date()) }
      // } else { gr_date_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }


      self.register_detail_events();

      self.register_custom_events();
      self.register_additional_events();

      let text = '';
      for (let i = 0; i < list_status_arr.length; i++) {
        if (list_status_arr[i].id == self.model.get("status")) {
          text = list_status_arr[i].name;
        }
      }
      self.$el.find("#status").val(text);

      self.$el.find('[data-id="net_amount"]').html(self.getApp().format_number(
        self.model.get("net_amount")) + " VND");

      self.$el.find('#btn_import_excel').unbind("click").bind("click", function (event) {
        event.preventDefault();
        // creating input on-the-fly
        let input_attach_file = $(document.createElement("input"));
        input_attach_file.attr("type", "file");
        // add onchange handler if you wish to get the file :)
        input_attach_file.trigger("click"); // opening dialog
        input_attach_file.on('change', function (event) {
          let selectedFile = event.target.files[0];
          let size = selectedFile.size;
          // Validate file
          let excel_type = "good_receipt_details";
          if (size <= 10000000) {
            self.upload_func(selectedFile, excel_type);
          } else {
            self.getApp().notify({ message: "The file is too large, please choose a smaller file" }, { type: "warning" });
          }
        });
        return false;
      });

      self.$el.find("#btn_export_excel").unbind("click").bind("click", function () {
        console.log("self.model_objects=============================", self.model_objects);

        self.export_excel(self.model_objects);
      });

    },

    register_custom_events: function () {
      var self = this;

      self.$el.find('#referer_info').closest(".row-model-view").show();
      self.$el.find('#referer_info_title').html("Đơn đặt hàng");
      let model_id = this.getApp().getRouter().getParam("id");
      self.selectize_supplier();
      self.selectize_referer_info();
    },
    register_additional_events: function () {
      const self = this;
      self.$el.find("#btn_save").unbind("click").bind("click", function () {
        self.action_type = "status_update";
        self.quantity_update = true;
        self.action_status = 3;
        self.saveModel();
      });

      self.$el.find("#btn_complete").unbind("click").bind("click", function () {
        self.action_type = "status_update";
        self.action_status = 1;
        self.saveModel();
      });
    },
    set_default: function () {
      var self = this;
      self.model.set(self.default_create_data);
    },
    saveModel: function () {
      var self = this;

      self.details_normalization();
      if (!self.validate_data()) { return false; };

      let ajax_type = "POST";
      let model_id = this.getApp().getRouter().getParam("id");
      if (!!model_id) { ajax_type = 'PUT'; self.action_type = self.put_action_type; }
      let ajax_url = self.getApp().serviceIvtURL + self.urlPrefix + self.path_collection_name +
        "?action_type=" + self.action_type + "&quantity_update=" + self.quantity_update;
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
          self.getApp().notify({ message: response_text }, { type: "success" });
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
    validate_data: function (save_model = true) {
      var self = this;
      let return_value = true;
      var keys = {
        "supplier_uid": "Nhà cung cấp",
        "to_warehouse_uid": "Vận chuyển tới",
        "gr_date": "Thời gian nhập"
      }
      let notify_value = '';
      self.$el.find('.is-valid').removeClass('is-valid');
      self.$el.find('.is-invalid').removeClass('is-invalid');
      let container_keys = ["supplier_uid", "to_warehouse_uid"];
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
      if (!!save_model && self.model.get("gr_details").length == 0) {
        return_value = false;
        notify_value = notify_value + 'Danh sách hàng hóa ';
      }
      if (!return_value) {
        let response_text = "Xin mời điền " + notify_value;
        self.getApp().notify({ message: response_text }, { type: "warning" });
      }
      return return_value;
    },
    details_normalization: function () {
      const self = this;
      for (let i = 0; i < self.model_objects.length; i++) {
        if (!self.model_objects[i]?.id || !self.model_objects[i]?.item_uid || !self.model_objects[i]?.unit_uid) {
          self.model_objects.splice(i, 1);
          i--;
        }
        if (!self.model_objects[i]?.quantity) { self.model_objects[i]["quantity"] = 0 }
        if (!self.model_objects[i]?.request_quantity) { self.model_objects[i]["request_quantity"] = 0 }
        if (!self.model_objects[i]?.price) { self.model_objects[i]["price"] = 0 }
        if (!self.model_objects[i]?.sub_total) { self.model_objects[i]["sub_total"] = 0 }
      }
      self.model.set("gr_details", self.model_objects);
    },

    export_excel: function (datas_source = null) {
      var self = this;
      if (!datas_source) { return false; }

      let fields = [
        { field: "stt", label: "STT", width: 5 },
        { field: "item_no", label: "Mã Hàng hóa", width: 20, },
        { field: "item_name", label: "Tên Hàng hóa", width: 40, },
        { field: "unit_no", label: "Mã ĐVT", width: 20, },
        { field: "unit_name", label: "Tên ĐVT", width: 40, },
        { field: "quantity", label: "Số lượng", width: 20, },
        { field: "price", label: "Giá", width: 20, },
        { field: "vat", label: "VAT", width: 20, },
        { field: "net_amount", label: "Tổng", width: 20, },
      ];

      var title = "good-receipt-details-" + Date.now();

      var report = gonrin.spreadsheet({
        name: title,
        fields: fields,
        dataSource: self.format_excel_data(datas_source),
        excel: {
          file_name: title + ".xlsx"
        }
      });
      report.save_excel();

    },
    format_excel_data: function (datas_source = null) {
      var self = this;
      if (!datas_source) { return []; }
      let resp = [];
      let start_index = 0;
      for (let i = 0; i < datas_source.length; i++) {
        start_index++;
        let obj = { "stt": start_index };

        obj["item_no"] = '';
        if (!!datas_source[i].item && !!datas_source[i].item?.item_id) {
          obj["item_no"] = datas_source[i].item.item_id;
        }
        obj["item_name"] = '';
        if (!!datas_source[i].item && !!datas_source[i].item?.item_name) {
          obj["item_name"] = datas_source[i].item.item_name;
        }
        obj["unit_no"] = '';
        if (!!datas_source[i].unit && !!datas_source[i].unit?.unit_id) {
          obj["unit_no"] = datas_source[i].unit.unit_id;
        }
        obj["unit_name"] = '';
        if (!!datas_source[i].unit && !!datas_source[i].unit?.unit_name) {
          obj["unit_name"] = datas_source[i].unit.unit_name;
        }

        obj["quantity"] = datas_source[i].quantity;
        obj["price"] = datas_source[i].price;
        obj["vat"] = datas_source[i].vat;
        obj["net_amount"] = datas_source[i].net_amount;

        resp.push(obj);
      }
      return resp;
    },
    upload_func: function (selectedFile, excel_type = null) {
      var self = this;
      if (!excel_type) { return false; }
      var url = self.getApp().serviceIvtURL + self.urlV3Prefix + "upload/import_excel/" +
        excel_type + "/0";
      var form = document.createElement('form');
      form.enctype = "multipart/form-data";
      //FormData object to store all form key/values
      var formData = new FormData(form);
      if (selectedFile) {
        var file_name = selectedFile.name;
        formData.append('file', selectedFile, file_name); //task_attachment
      }
      // formData.append("project_id", project_id);
      // formData.append("expense_claim_id", expense_claim_id);
      var request = new XMLHttpRequest();
      request.onreadystatechange = function () {
        let this_ = this;
        if (request.readyState === XMLHttpRequest.DONE) {
          if (request.status === 200) {
            console.log("Success!!");
            let response = JSON.parse(request.responseText);
            console.log("response==============================", response);
            self.model_objects.push(...response["objects"]);
            console.log("self.model_objects===========================", self.model_objects);            
            self.calculate_net_amount();
            self.render_gr_details();
            self.getApp().notify({ message: "Import thành công!" }, { type: "success" }, 300);
          } else {
            console.log("Error!");
            //   let response = JSON.parse(request.responseText);
            self.getApp().notify({ message: "UNKNOWN ERROR" }, { type: "danger" }, 300);
          }
        }
      };
      request.open("POST", url);
      let token = getCookie("X-USER-TOKEN");
      request.setRequestHeader("X-USER-TOKEN", token);

      self.getApp().showloading();
      request.send(formData);
      request.onloadend = function () {
        self.getApp().hideloading(); console.log("Request completed!");
      };
    },
    calculate_net_amount: function (save_model = true) {
      var self = this;
      let net_amount = 0;
      for (let i = 0; i < self.model_objects.length; i++) {
        if (!!self.model_objects[i].net_amount) {
          net_amount += self.model_objects[i].net_amount;
        }
      }
      self.model.set("net_amount", net_amount);

      self.$el.find('[data-id="net_amount"]').html(self.getApp().format_number(
        self.model.get("net_amount")) + " VND");
    },
    load_supplier: function (query = '', callback) {
      var self = this;
      let extra_params = '';
      if (!!query) {
        extra_params = extra_params + "&search=" + query;
      }
      var ajax_url = (self.getApp().serviceIvtURL || "") + self.urlPrefix +
        "catalogs/suppliers?results_per_page=10&active=1" + extra_params;
      $.ajax({
        url: ajax_url, type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.data);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_supplier: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#supplier_uid").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "supplier_name",
        searchField: ["supplier_name", "supplier_id"],
        preload: true,
        placeholder: 'Chọn nhà cung cấp....',
        selectOnTab: true,
        load: function (query, callback) {
          let supplier_uid = self.model.get('supplier_uid'); // chua optimize
          if (count == 0 && !!self.model.get('supplier')) {
            self.$el.find('#supplier_uid')[0].selectize.addOption({
              id: supplier_uid,
              supplier_id: self.model.get('supplier')?.supplier_id,
              supplier_name: self.model.get('supplier')?.supplier_name
            })
            self.$el.find('#supplier_uid')[0].selectize.setValue(supplier_uid);
            count += 1;
          }
          self.inited_supplier = true;
          self.load_supplier(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.supplier_name ? '<span class="name">' + escape(item.supplier_name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.supplier_name ? `<div class=" float-left px-0" style="display:block ; 
                font-size: 16px;">` + item.supplier_name + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#supplier_uid")[0].selectize.options[value];
          delete slt_obj["$order"];
          self.model.set({
            "supplier_uid": value,
            "supplier": slt_obj
          });
          // self.control_gr_details();
          if (self.inited_supplier) {
            self.$el.find('#referer_info')[0].selectize.clear();
            self.$el.find("#referer_info")[0].selectize.clearOptions();
            self.$el.find('#referer_info')[0].selectize.load(function (callback) {
              self.load_purchase_order('', callback);
            });
            self.model_objects = [];
            self.model.set({ "referer_info": [] });
            self.render_gr_details();
          }
        },
        onItemRemove: function (value) {
          self.model.set({
            "supplier_uid": null,
            "supplier": null
          });
          // self.control_gr_details();
          self.$el.find('#referer_info')[0].selectize.clear();
          self.$el.find("#referer_info")[0].selectize.clearOptions();
          self.$el.find('#referer_info')[0].selectize.load(function (callback) {
            self.load_purchase_order('', callback);
          });
          self.model.set({ "referer_info": [] });
        }
      });
    },

    load_warehouse: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'warehouse_type': { '$eq': 0 } }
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
      var url =
        (self.getApp().serviceIvtURL || "") + "/api/v3/catalogs/ivt_warehouse?results_per_page=20" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          if (Array.isArray(response.objects) && response.objects.length == 1) {
            let default_object = response.objects[0];
            console.log("default_object=============", default_object);
            self.$el.find('#to_warehouse_uid')[0].selectize.addOption({
              id: default_object.id,
              warehouse_id: default_object.warehouse_id,
              warehouse_name: default_object.warehouse_name,
              warehouse_address: default_object.warehouse_address
            })
            self.$el.find('#to_warehouse_uid')[0].selectize.setValue(default_object.id);
          }
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });

    },
    selectize_to_warehouse: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#to_warehouse_uid").selectize({
        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "warehouse_name",
        searchField: ["warehouse_name", "warehouse_id"],
        preload: true,
        placeholder: 'Chọn kho đến ...',
        selectOnTab: true,
        load: function (query, callback) {
          let to_warehouse_uid = self.model.get('to_warehouse_uid'); // chua optimize
          if (count == 0 && !!self.model.get('to_warehouse')) {
            self.$el.find('#to_warehouse_uid')[0].selectize.addOption({
              id: to_warehouse_uid,
              warehouse_id: self.model.get('to_warehouse')?.warehouse_id,
              warehouse_name: self.model.get('to_warehouse')?.warehouse_name,
              warehouse_address: self.model.get('to_warehouse')?.warehouse_address
            })
            self.$el.find('#to_warehouse_uid')[0].selectize.setValue(to_warehouse_uid);
            count += 1;
          }
          self.load_warehouse(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.warehouse_id) { text = text + item.warehouse_id + ' - '; }
            if (!!item.warehouse_name) { text = text + item.warehouse_name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.warehouse_id) { text = text + item.warehouse_id + ' - '; }
            if (!!item.warehouse_name) { text = text + item.warehouse_name; }
            return '<div><span class="px-0" style="font-size: 16px;">'
              + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#to_warehouse_uid")[0].selectize.options[value];
          delete slt_obj["$order"];
          self.model.set({
            "to_warehouse_uid": value,
            "to_warehouse": slt_obj
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "to_warehouse_uid": null,
            "to_warehouse": null
          });
        }
      });
    },

    load_purchase_order: function (query = '', callback) {
      var self = this;
      let extra_params = '';
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'status': { '$eq': 5 } },
        { 'po_type': { '$eq': "external" } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'po_id': { '$likeI': query } }
          ]
        });
      }
      if (!!self.model.get("supplier_uid")) {
        arr_filters.push(
          { 'supplier_uid': { '$eq': self.model.get("supplier_uid") } }
        );
      }
      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      var ajax_url = (self.getApp().serviceIvtURL || "") + self.urlV3Prefix +
        "services/ivt_purchase_order?results_per_page=10&active=1&status=5&types=external"
        + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");;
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
    selectize_referer_info: function () {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#referer_info").selectize({
        maxItems: 20,
        plugins: ["remove_button"],
        valueField: "id",
        labelField: "po_id",
        searchField: ["po_id"],
        preload: true,
        placeholder: 'Chọn đơn đặt hàng ...',
        selectOnTab: true,
        delimiter: ",",
        persist: false,
        load: function (query, callback) {
          let referer_info_arr = self.model.get('referer_info') || [];
          if (count == 0 && referer_info_arr.length > 0) {
            let referer_info_id_arr = [];
            referer_info_arr.forEach(element => {
              referer_info_id_arr.push(element?.financial_paper_uid);
              self.$el.find('#referer_info')[0].selectize.addOption({
                id: element?.financial_paper_uid,
                po_id: element?.financial_paper_id
              })
            });
            self.$el.find('#referer_info')[0].selectize.setValue(referer_info_id_arr);
            count += 1;
          }
          self.inited_referer_info = true;
          self.load_purchase_order(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.po_id) { text = text + item.po_id; };
            return '<div class="item" data-item-id="' + item.id + '"><span class="name">'
              + text + '</span></div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.po_id ? `<div class=" float-left px-0" style="display:block ; 
                font-size: 16px;">` + item.po_id + '</div>' : '');
            return '<div>' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#referer_info")[0].selectize.options[value];
          delete slt_obj["$order"];
          let model_referer_info = self.model.get("referer_info") || [];
          model_referer_info.push({
            "financial_paper_uid": value,
            "financial_paper_id": slt_obj.po_id,
            "financial_paper_type": "PO",
            "financial_paper_extra": ''
          });
          self.model.set({ "referer_info": model_referer_info });
          if (!!self.inited_referer_info) { self.fetch_purchase_order(); }

          self.$el.find("#referer_info").closest(".row-model-view").find(`[data-item-id]`).unbind("click").bind("click", function () {
            let doc_uid = this.getAttribute("data-item-id");
            self.getApp().getRouter().navigate("purchase-order/external/model?id=" + doc_uid);
          });
        },
        onItemRemove: function (value) {
          let model_referer_info = self.model.get("referer_info");
          for (var i = 0; i < model_referer_info.length; i++) {
            if (model_referer_info[i]?.financial_paper_uid === value) {
              model_referer_info.splice(i, 1);
              i--;
            }
          }
          self.model.set({ "referer_info": model_referer_info });
          if (!!self.inited_referer_info) { self.fetch_purchase_order(); }
        }
      });
    },
    fetch_purchase_order: function () {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      let referer_info_arr = self.model.get('referer_info') || [];
      let referer_info_id_arr = [];
      referer_info_arr.forEach(element => {
        referer_info_id_arr.push(element?.financial_paper_uid);
      })

      arr_filters.push({ 'id': { '$in': referer_info_id_arr } });

      var query_filter = {
        "filters": {
          "$and": arr_filters
        },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      let ajax_url = (self.getApp().serviceIvtURL || "") + self.urlV3Prefix +
        "services/ivt_purchase_order?results_per_page=1000&active=1" + extra_params +
        (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: ajax_url, type: "GET",
        dataType: "json",
        success: function (response) {
          self.model_objects = [];
          for (let i = 0; i < response.objects.length; i++) {
            for (let j = 0; j < response.objects[i].details.length; j++) {
              const element = response.objects[i].details[j];
              let return_obj = { ...element, ...{ "purchase_qty": element.quantity } }
              self.model_objects.push(return_obj);
              // self.model_objects.push(element);
            }
          }
          // self.calculate_net_amount();
          self.render_gr_details();
        },
        error: function () {
          console.log("fetch error");
        },
        complete: function () {
          self.calculate_net_amount();
        }
      });
    },
    register_detail_events: function () {
      var self = this;

      // self.selectize_gr_item();
      // self.selectize_gr_unit();
      self.render_gr_details();

      // this.$el.find('#ivt_gr_detail_id').val(gonrin.uuid());
      self.$el.find("#btn_add_purchase_detail").unbind("click").bind("click", function () {
        self.add_detail_element();
      });
    },

    load_gr_item: function (query = '', callback, gr_detail_uid = null) {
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
      if (!!self.model.get("supplier_uid")) {
        extra_params = extra_params + "&supplier_uid=" + self.model.get("supplier_uid");
      }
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
    selectize_gr_item: function (gr_detail_uid = null) {
      var self = this;
      if (!gr_detail_uid) { return false; }
      let { item_ele, unit_ele, quantity_ele } = self.get_input_element(gr_detail_uid);
      if (!item_ele) { return false; }
      let item_uid = null, detail_object = {};
      self.model_objects.forEach(element => {
        if (element?.id == gr_detail_uid) { item_uid = element.item_uid; detail_object = element; }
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
          self.load_gr_item(query, callback);
          // self.inited_item = true;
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
          let check_employee_modify_tontai = self.check_employee_modify_tontai(gr_detail_uid, value);
          if (check_employee_modify_tontai) {
            self.getApp().notify({
              message: `Hàng hóa (${slt_obj?.item?.item_name || ''}) 
              đã tồn tại!` }, { type: "warning" });
            item_ele[0].selectize.clear();
            item_ele[0].selectize.clearOptions();
            item_ele[0].selectize.load(function (callback) {
              self.load_gr_item('', callback, gr_detail_uid);
            });
            return false;
          }
          // delete slt_obj["$order"];
          self.temp_ivt_gr_detail['item_uid'] = value;
          self.temp_ivt_gr_detail['item'] = {
            item_id: slt_obj?.item_id,
            item_name: slt_obj?.item_name,
          }

          self.process_gr_details(gr_detail_uid, {
            "item_uid": value,
            "item": {
              "item_id": slt_obj?.item_id,
              "item_name": slt_obj?.item_name
            }
          });
          self.$el.find(`tr[data-detail_objectid="${gr_detail_uid}"]`).find(
            `td[data-ele="item_id"] div`).html(slt_obj?.item_id || '');
          unit_ele[0].selectize.clear();
          unit_ele[0].selectize.clearOptions();

          unit_ele[0].selectize.load(function (callback) {
            self.load_gr_unit('', callback, gr_detail_uid);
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
          self.temp_ivt_gr_detail['item_uid'] = null;
          self.temp_ivt_gr_detail['item'] = null;
          self.process_gr_details(gr_detail_uid,
            { "item_uid": null, "item": null });

          unit_ele[0].selectize.clear();
          unit_ele[0].selectize.clearOptions();

          unit_ele[0].selectize.load(function (callback) {
            self.load_gr_unit('', callback, gr_detail_uid);
          });
        },
        onInitialize: function () {
          item_ele[0].selectize.focus();
        },
      });
    },
    load_gr_unit: function (query = '', callback, gr_detail_uid = null) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      if (!!self.temp_ivt_gr_detail['item_uid']) {
        arr_filters.push({ 'from_item_uid': { '$eq': self.temp_ivt_gr_detail['item_uid'] } });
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
    selectize_gr_unit: function (gr_detail_uid = null) {
      var self = this;
      if (!gr_detail_uid) { return false; }
      let { item_ele, unit_ele, quantity_ele } = self.get_input_element(gr_detail_uid);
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
          self.load_gr_unit(query, callback);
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
        // render: {
        //   item: function (item, escape) {
        //     return '<div class="item">' +
        //       (item.unit_name ? '<span class="ten">' + escape(item.unit_name) + '</span>' : '') +
        //       '</div>';
        //   },
        //   option: function (item, escape) {
        //     var text = "";
        //     text = (item.unit_name ? '<div class=" float-left px-0 item_option_selectize">'
        //       + item.unit_name + '</div>' : '');
        //     return '<div class=" px-2 border-bottom">' + text + '</div>';
        //   }
        // },
        onItemAdd: function (value, $item) {
          let slt_obj = unit_ele[0].selectize.options[value];
          // delete slt_obj["$order"];
          self.temp_ivt_gr_detail['unit_uid'] = value;
          self.temp_ivt_gr_detail['unit'] = {
            unit_id: slt_obj?.unit_id,
            unit_name: slt_obj?.unit_name,
          }
          self.process_gr_details(gr_detail_uid, {
            "unit_uid": value,
            "unit": {
              "unit_id": slt_obj?.unit_id,
              "unit_name": slt_obj?.unit_name
            }
          });
          // self.$el.find('#quantity').focus().select();
        },
        onItemRemove: function () {
          self.temp_ivt_gr_detail['unit_uid'] = null;
          self.temp_ivt_gr_detail['unit'] = null;
          self.process_gr_details(gr_detail_uid,
            { "unit_uid": null, "unit": null });
        }
      });
    },

    render_gr_details: function () {
      var self = this;
      this.$el.find(this.table_id).find('table tbody').html('');
      this.$el.find(this.table_id).find('#no_res_grid').remove();
      let stt = 0;
      // let list_item_uid = [];
      console.log("self.model_objects=====================================", self.model_objects);
      // self.model_objects.forEach(function (detail_object, index) {
      //   self.appendHtml(stt, detail_object);
      //   // stt = stt + 1;
      //   if (!list_item_uid.includes(detail_object?.item_uid)) {
      //     stt = stt + 1;
      //   }
      //   list_item_uid.push(detail_object?.item_uid);
      // });
      self.model_objects.forEach(function (detail_object, index) {
        let detail_gr_obj_html = self.gen_detail_html(stt, detail_object);
        // let trow_ = $(detail_gr_obj_html).data("row_data", detail_object);
        let trow_ = $(detail_gr_obj_html).data("row_data", { ...detail_object, ...{ "stt": stt } });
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
        self.render_gr_details();
        let detail_object_id = this1.dataset.detail_objectid;
        self.$el.find('tr').removeClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).addClass("bg_modify");
        self.$el.find(`tr[data-detail_objectid="${detail_object_id}"]`).attr("data-currinput", "1");
        // self.$el.find(this).closest('tr').addClass("bg_modify");
        // self.$el.find(this).closest('tr').attr("data-currinput", "1");
        self.gen_input_element(detail_object_id);
      });
    },

    gen_detail_html: function (index = null, detail_gr_obj = {}) {
      var self = this;

      let detail_gr_obj_html = `<tr class="align-middle" data-detail_objectid="${detail_gr_obj?.id ?? ''}">
          <td class="text-center" colspan="1">${index + 1}</td>
          <td class="" colspan="1" data-ele="item_id">
              <div class="">
                  ${detail_gr_obj?.item?.item_id ?? ''}
              </div>
          </td>
          <td class="" colspan="1" data-ele="item">
              <div class="">
                  ${detail_gr_obj?.item?.item_name ?? ''}
              </div>
          </td>
          <td class="" colspan="1" data-ele="unit">
              <div class="text-center">
                  ${detail_gr_obj?.unit?.unit_name ?? ''}
              </div>
          </td>  
          <td colspan="1" data-ele="purchase_qty">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.purchase_qty)}
              </div>
          </td>       
          <td colspan="1" data-ele="quantity">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.quantity)}
              </div>
          </td>        
          <td colspan="1" data-ele="price_without_vat">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.price_without_vat)}
              </div>
          </td>
          <td colspan="1" data-ele="vat">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.vat)}
              </div>
          </td>                
          <td colspan="1" data-ele="price">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.price)}
              </div>
          </td>
          <td colspan="1" data-ele="net_amount">
              <div class="text-right">
                  ${self.getApp().format_number(detail_gr_obj?.net_amount)}
              </div>
          </td>
          <td class="text-center" colspan="1">
              <span style="color:red; font-size:1.5rem;" class="fas fi fa-trash hover-pointer hover-grow1" 
                  data-act="delete" data-detail_objectid="${detail_gr_obj?.id ?? ''}"></span>
          </td>
      </tr>`;
      return detail_gr_obj_html;
    },
    add_detail_element: function () {
      let gr_uid = gonrin.uuid();
      this.model_objects.push({ "id": gr_uid });
      this.render_gr_details();
      this.gen_input_element(gr_uid)
    },
    gen_input_element: function (detail_objectid = null) {
      const self = this;
      console.log("detail_objectid============", detail_objectid);
      let detail_object = {};
      let gr_detail_uid = detail_objectid;
      self.model_objects.forEach(element => {
        if (element?.id == gr_detail_uid) { detail_object = element; }
      });
      if (!detail_objectid) { return true; }
      // let data_row = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).data("row_data");
      let item_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="item"]`);
      let unit_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="unit"]`);
      let quantity_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="quantity"]`);
      let price_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="price"]`);
      let vat_ele = self.$el.find(`tr[data-detail_objectid="${detail_objectid}"]`).find(
        `td[data-ele="vat"]`);

      let quantity_input = $(`<input placeholder="Số lượng" type="number" data-id="quantity" 
          class="form-control text-center">`).val(detail_object?.quantity || 0);
      quantity_ele.find("div").html(quantity_input);
      let price_input = $(`<input placeholder="Giá" type="number" data-id="price" 
          class="form-control text-center">`).val(detail_object?.price || 0);
      price_ele.find("div").html(price_input);
      let vat_input = $(`<input placeholder="Nhập VAT" type="number" data-id="vat" 
          class="form-control text-center">`).val(detail_object?.vat || 0);
      vat_ele.find("div").html(vat_input);

      self.selectize_gr_unit(detail_objectid);
      self.selectize_gr_item(detail_objectid);

      item_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      unit_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      quantity_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      price_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      vat_ele.unbind("click").bind("click", function (event) {
        event.stopPropagation();
      });
      // quantity_ele.find("input").off("change").on("change", function (event) {}
      quantity_ele.find("input").off("change").on("change", function (event) {
        let quantity_value = this.value;
        self.process_gr_details(detail_objectid, { "quantity": quantity_value });
      });
      price_ele.find("input").off("change").on("change", function (event) {
        let price_value = this.value;
        self.process_gr_details(detail_objectid, { "price": price_value });
      });
      vat_ele.find("input").off("change").on("change", function (event) {
        let vat_value = this.value;
        self.process_gr_details(detail_objectid, { "vat": vat_value });
      });

      let tabPressed = false;
      self.$el.find(self.table_id).on("keydown", function (event) {
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = true; }
      });
      self.$el.find(self.table_id).on("keyup", function (event) {
        if (event.keyCode === 9) { tabPressed = false; }
        if (event.keyCode === 9 && !event.shiftKey) { tabPressed = false; }
        if (event.keyCode === 9 && event.shiftKey) { tabPressed = false; }
      });

      self.$el.find(`tr[data-detail_objectid="${detail_objectid}"] td[data-ele="price"] input`).off(
        "blur").on("blur", function (event) {
          if (!tabPressed) { return; }
          let next_detail_uid = null;
          for (let i = 0; i < self.model_objects.length; i++) {
            if (self.model_objects[i].id != detail_objectid) { continue; }
            if (!self.model_objects[i + 1]) { break; }
            next_detail_uid = self.model_objects[i + 1].id;
          }
          self.temp_ivt_gr_detail = {};
          self.render_gr_details();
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
        `td[data-ele="quantity"] input`);
      // return [item_ele, unit_ele, quantity_ele];
      return { "item_ele": item_ele, "unit_ele": unit_ele, "quantity_ele": quantity_ele };
    },
    process_gr_details: function (gr_detail_uid = null, object_data = {}) {
      const self = this;
      if (!gr_detail_uid) { return false; }
      console.log("process_gr_details", gr_detail_uid, object_data);

      let process_modify = false;
      self.model_objects.forEach(element => {
        if (element?.id == gr_detail_uid) {
          process_modify = true;
          for (const key in object_data) {
            if (Object.prototype.hasOwnProperty.call(object_data, key)) {
              element[key] = object_data[key];
            }
          }

          let quantity_value = parseFloat(element?.quantity || 0) || 0;
          let price_value = parseInt(element?.price || 0) || 0;
          let vat_value = parseInt(element?.vat || 0) || 0;
          if (vat_value > 100) { vat_value = 100 }
          let price_without_vat_value = Math.ceil(price_value * (1 - vat_value / 100) * 100) / 100;
          let net_amount = Math.ceil((quantity_value * price_value) * 100) / 100;
          element["price_without_vat"] = price_without_vat_value;
          element["net_amount"] = net_amount;

          self.$el.find(`tr[data-detail_objectid="${gr_detail_uid}"]`).find(
            `td[data-ele="price_without_vat"] div`).html(
              self.getApp().format_number(price_without_vat_value));
          self.$el.find(`tr[data-detail_objectid="${gr_detail_uid}"]`).find(`td[data-ele="net_amount"] div`
          ).html(self.getApp().format_number(net_amount));
        }
      });
      if (!process_modify) {
        self.model_objects.push({ ...{ "id": gr_detail_uid, ...object_data } })
      }
      self.calculate_net_amount();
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
    check_employee_modify_tontai: function (detail_id = null, item_uid = null, unit_uid = null) {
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
      var net_amount_vn = null;
      data["amount_text"] = "";
      if ((data.net_amount !== null) && (data.net_amount > 0)) {
        console.log("data.net_amount: ", data.net_amount);

        net_amount_vn = to_vietnamese('' + data.net_amount);
        net_amount_vn = net_amount_vn.charAt(0).toUpperCase() + net_amount_vn.slice(1);
        data["amount_text"] = net_amount_vn + " đồng.";
      }

      if (!!data.net_amount) {
        data["net_amount"] = self.getApp().format_number(data?.net_amount);
      }

      data["to_warehouse_name"] = data?.to_warehouse?.warehouse_name ?
        data?.to_warehouse?.warehouse_name : "";
      if (data?.to_warehouse?.warehouse_id) {
        data["to_warehouse_name"] += " (" + data.to_warehouse.warehouse_id + ")"
      }
      data["to_warehouse_address"] = data?.to_warehouse?.warehouse_address ?
        data.to_warehouse.warehouse_address : "";
      if (!!data["to_warehouse_address"]) {
        data["to_warehouse_address"] = "Địa điểm: " + data["to_warehouse_address"]
      }
      // if (!!data.net_amount) {
      //     data.net_amount = new Intl.NumberFormat('vi-VN').format(data.net_amount);
      // }

      // if ((!!data.balance_info) && (!!data.balance_info.to_balance_value)) {
      //     data.to_balance_value = new Intl.NumberFormat('vi-VN').format(data.balance_info.to_balance_value);
      // }
      // console.log("self.getApp().isCordova: ", self.getApp().isCordova);

      data["gr_details_tr"] = '';
      if (data["gr_details"].length == 0) {
        data["gr_details_tr"] = `<tr><td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</td>
            <td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
      }
      for (let i = 0; i < data["gr_details"].length; i++) {
        const element = data["gr_details"][i];
        data["gr_details_tr"] += `<tr><td class="text-center">${i + 1}</td>
            <td>${element?.item?.item_name}</td>
            <td>${element?.item?.item_id}</td>
            <td class="text-center">${element?.unit?.unit_name}</td>
            <td class="text-right">${self.getApp().format_number(element?.purchase_qty)}</td>
            <td class="text-right">${self.getApp().format_number(element?.quantity)}</td>
            <td class="text-right">${self.getApp().format_number(element?.price)}</td>
            <td class="text-right">${self.getApp().format_number(element?.net_amount)}</td></tr>`;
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
  });
});



