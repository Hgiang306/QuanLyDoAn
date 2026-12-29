define(function (require) {
  "use strict";
  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');

  var template = require("text!./tpl/model.html");
  var schema = require("json!ivtschema/IvtRecipeSchema.json");
  var Helper = require("ivtapp/common/Helper");

  var ivt_item_type_obj = require("json!ivtapp/constant/ivt_item_type.json");

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v3/",
    urlV3Prefix: "/api/v3/",
    onInit: true,
    collectionName: "catalogs/ivt_recipe",
    path_collection_name: "catalogs/ivt_recipe",
    action_type: "manual",
    action_status: 1,
    default_create_data: { "recipe_details": [] },
    tools: [],
    containner_item: "#dependent-detail-container",
    // pathCheck: "kiemtra_tontai/",
    table_id: "#dependent-detail-container",
    inited_supplier: false,
    inited_referer_info: false,
    inited_item: false,

    tools: [],
    uiControl: {},
    render: function () {
      var self = this;

      self.temp_ivt_recipe_detail = {};
      self.check_tontai_flag = false;
      self.model_objects = [];
      self.inited_supplier = false;
      self.inited_referer_info = false;
      self.inited_item = false;

      self.action_type = "manual";
      self.action_status = 1;
      self.put_action_type = "status_update";


      var model_id = this.getApp().getRouter().getParam("id");
      if (model_id) {
        let ajax_type = "GET";
        let ajax_url = self.getApp().serviceIvtURL + self.urlPrefix + self.collectionName + "/" + model_id;
        $.ajax({
          url: ajax_url, type: ajax_type,
          dataType: "json",
          beforeSend: function () {
            self.getApp().showloading();
          },
          success: function (response) {
            console.log("response=============================================", response);
            self.model.set(response);
            self.model_objects = self.model.get("recipe_details");
            self.applyBindings();
            self.registerEvents();
            // self.$el.find("#btn_cancel").show();
            // self.$el.find("#btn_confirm").show();
            self.$el.find('#btn_create').show();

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
        self.set_default();
        self.applyBindings();
        self.registerEvents();
        self.check_tontai_flag = true;
      }
    },
    registerEvents: function () {
      var self = this;

      let model_id = this.getApp().getRouter().getParam("id");
      // if (!!model_id) {
      //   self.$el.find("#gr_id").closest(".row-model-view").show();
      // }

      self.$el.find("#back_to_collection").unbind("click").bind("click", function () {
        self.getApp().getRouter().navigate(self.collectionName + "/collection");
      });

      let from_date_el = self.$el.find("#from_date");
      let to_date_el = self.$el.find("#to_date");

      self.$el.find('#btn_create').click(function () {
        self.getApp().getRouter().navigate(self.collectionName + "/model");
      });
      self.$el.find("#btn_save").unbind("click").bind("click", function () {
        self.saveModel();
      });
      self.$el.find('#btn_back').click(function () {
        self.getApp().getRouter().navigate(self.collectionName + "/collection");
      });

      from_date_el.datepicker({
        classes: "", language: "vi",
        startDate: self.getApp().adpk_startDate_00(), dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("from_date", timestamp);
          // to_date_el.focus();
        },
        onShow: function (event) { },
        onHide: function (event) { },
      });
      if (!!self.model.get("from_date")) {
        from_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("from_date")) * 1000))
      } else if (!model_id) {
        from_date_el.datepicker().data("datepicker").selectDate(
          new Date(new Date().setHours(0, 0, 0, 0)))
      }

      to_date_el.datepicker({
        classes: "", language: "vi",
        startDate: self.getApp().adpk_startDate_00(), dateFormat: "dd/mm/yyyy",
        position: "bottom left",
        offset: 12, timepicker: true,
        dateTimeSeparator: " ", timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("to_date", timestamp);
          // self.$el.find('#recipe_item_uid')[0].selectize.focus();
        },
        onShow: function (event) { },
        onHide: function (event) { },

      });
      if (!!self.model.get("to_date")) {
        to_date_el.datepicker().data("datepicker").selectDate(
          new Date(parseInt(self.model.get("to_date")) * 1000))
      } else if (!model_id) {
        to_date_el.datepicker().data("datepicker").selectDate(
          new Date(new Date().setHours(23, 59, 59, 0)))
      }

      self.register_detail_events();

      self.register_custom_events();
      self.register_additional_events();
    },

    register_custom_events: function () {
      var self = this;

      // self.$el.find('#referer_info').closest(".row-model-view").show();
      // self.$el.find('#referer_info_title').html("Đơn đặt hàng");
      // let model_id = this.getApp().getRouter().getParam("id");

      self.selectize_item();
      self.selectize_unit();
      self.switchUI();
    },
    register_additional_events: function () {
      return false;
    },
    set_default: function () {
      var self = this;
      self.model.set(self.default_create_data);
    },
    saveModel: function () {
      var self = this;
      self.model.set("recipe_details", self.model_objects);
      if (!self.validate_data()) {
        return false
      };
      let ajax_url = self.getApp().serviceIvtURL + self.urlPrefix + self.collectionName;
      let ajax_type = "POST";
      let model_json = self.model.toJSON();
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
    validate_data: function (save_model = true) {
      var self = this;
      let return_value = true;
      var keys = {
        "item_uid": "Hàng hóa"
      }
      let notify_value = '';
      self.$el.find('.is-valid').removeClass('is-valid');
      self.$el.find('.is-invalid').removeClass('is-invalid');
      let container_keys = ["item_uid", "unit_uid	"];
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
      if (!!save_model && self.model.get("recipe_details").length == 0) {
        return_value = false;
        notify_value = notify_value + 'Danh sách hàng hóa ';
      }
      if (!return_value) {
        let response_text = "Xin mời điền " + notify_value;
        self.getApp().notify({ message: response_text }, { type: "warning" });
      }
      return return_value;
    },
    // calculate_net_amount: function (save_model = true) {
    //   var self = this;
    //   let net_amount = 0;
    //   for (let i = 0; i < self.model_objects.length; i++) {
    //     if (!!self.model_objects[i].net_amount) {
    //       net_amount += self.model_objects[i].net_amount;
    //     }
    //   }
    //   self.model.set("net_amount", net_amount);

    //   self.$el.find('[data-id="net_amount"]').html(self.getApp().format_number(
    //     self.model.get("net_amount")) + " VND");
    // },
    load_item: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'item_type_no': { '$eq': "PRODUCT" } }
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
    selectize_item: function (input_id) {
      var self = this;
      var count = 0;
      var model_id = this.getApp().getRouter().getParam("id");
      var $select = self.$el.find("#item_uid").selectize({

        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "item_name",
        searchField: ["item_name", "item_id"],
        preload: true,
        placeholder: 'Chọn hàng hóa....',
        selectOnTab: true,
        load: function (query, callback) {
          let item_uid = self.model.get('item_uid'); // chua optimize
          if (count == 0 && !!self.model.get('item')) {
            self.$el.find("#item_uid")[0].selectize.addOption({
              id: item_uid,
              item_id: self.model.get('item_no'),
              item_name: self.model.get('item_name')
            });
            self.$el.find("#item_uid")[0].selectize.setValue(item_uid);
            count += 1;
          }
          self.load_item(query, callback);
          self.inited_item = true;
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
            return '<div><span class="px-0" style="font-size: 16px;">'
              + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#item_uid")[0].selectize.options[value];
          // delete slt_obj["$order"];
          // delete slt_obj["stt"];
          // console.log("obj==============================", obj);
          self.model.set({
            "item_uid": value,
            "item_no": slt_obj?.item_id,
            "item_name": slt_obj?.item_name
          });
          if (!!self.inited_item) {
            let unit_uid = slt_obj["unit_uid"];
            if (!!unit_uid) {
              self.$el.find("#unit_uid")[0].selectize.addOption({
                id: unit_uid,
                unit_id: slt_obj?.unit?.unit_id,
                unit_name: slt_obj?.unit?.unit_name
              })

              self.$el.find("#unit_uid")[0].selectize.setValue(unit_uid);
            }
            self.$el.find("#from_date").focus();
          }
        },
        onItemRemove: function (value) {
          self.model.set({
            "item_uid": null,
            "item_no": null,
            "item_name": null,
            "unit_uid": null,
            "unit_no": null,
            "unit_name": null
          });
          self.$el.find('#unit_uid')[0].selectize.clear();
          self.$el.find("#unit_uid")[0].selectize.clearOptions();
          self.$el.find('#unit_uid')[0].selectize.load(function (callback) {
            self.load_unit('', callback);
          });
        },
        onInitialize: function (value) {
          if (!model_id) {
            self.$el.find('#item_uid')[0].selectize.focus();
          }
        },
      });
    },
    load_unit: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'unit_id': { '$likeI': query } },
            { 'unit_name': { '$likeI': query } }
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
        "catalogs/ivt_unit?results_per_page=10&active=1" + extra_params +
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
    selectize_unit: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#unit_uid").selectize({

        maxItems: 1,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "unit_name",
        searchField: ["unit_name", "unit_id"],
        preload: true,
        placeholder: 'Chọn đơn vị tính....',
        selectOnTab: true,
        load: function (query, callback) {
          let unit_uid = self.model.get('unit_uid');
          if (count == 0 && !!self.model.get('unit')) {
            self.$el.find("#unit_uid")[0].selectize.addOption({
              id: unit_uid,
              unit_id: self.model.get('unit_no'),
              unit_name: self.model.get('unit_name')
            })
            self.$el.find("#unit_uid")[0].selectize.setValue(unit_uid);
            count += 1;
          }
          self.load_unit(query, callback);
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
            return '<div><span class="px-0" style="font-size: 16px;">'
              + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#unit_uid")[0].selectize.options[value];
          // delete obj["$order"];
          // delete obj["stt"];
          self.model.set({
            "unit_uid": value,
            "unit_no": slt_obj.unit_id,
            "unit_name": slt_obj.unit_name
          });
        },
        onItemRemove: function (value) {
          self.model.set({
            "unit_uid": null,
            "unit_no": null,
            "unit_name": null
          })
        }
      });
    },

    switchUI: function () {
      var self = this;
      self.$el.find("input[id='active']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("active", 1);
        } else {
          self.model.set("active", 0);
        }
      });
      if (!!self.model.get("active")) {
        self.$el.find("input[id='active']").prop("checked", true);
      }

      self.$el.find("input[id='is_general']").unbind("click").bind("click", function ($event) {
        if (self.$el.find(this).is(":checked")) {
          self.model.set("is_general", 1);
        } else {
          self.model.set("is_general", 0);
        }
      });
      if (!!self.model.get("is_general")) {
        self.$el.find("input[id='is_general']").prop("checked", true);
      }
    },

    register_detail_events: function () {
      var self = this;

      self.selectize_recipe_item();
      self.selectize_recipe_unit();
      self.render_recipe_details();

      this.$el.find('#ivt_gr_detail_id').val(gonrin.uuid());
      self.$el.find("#btn_add_recipe").unbind("click").bind("click", function () {
        self.get_temp_ivt_recipe_detail();

        let modify_state = this.dataset.modify;
        if (modify_state == 1) {
          let modify_detail_state = self.modify_detail();
          if (!modify_detail_state) { return false; }
          this.dataset.modify = 0;
          this.innerHTML = '<i class="fas fa-plus mr-1"></i> Thêm';
          return false;
        }

        let return_value = true;
        let notify_val = '';
        let keys = { "item_uid": "Hàng hóa" };
        for (const key in keys) {
          if (Object.hasOwnProperty.call(keys, key)) {
            if (!self.temp_ivt_recipe_detail[key]) {
              notify_val = notify_val + keys[key] + ', ';
              return_value = false;
            }
          }
        }
        if (return_value) {
          if (self.check_hang_hoa_tontai(self.temp_ivt_recipe_detail['item_uid'])) {
            self.getApp().notify({ message: 'Hàng hóa đã tồn tại!' }, { type: "warning" });
            self.$el.find('#recipe_item_uid')[0].selectize.focus();
            return false;
          }
          self.model_objects.push(self.temp_ivt_recipe_detail);
          self.render_recipe_details();
          let message_modify = 'Thêm thành công chi tiết: ' +
            self.temp_ivt_recipe_detail["item_name"];
          // if (!!self.temp_ivt_recipe_detail['unit']['unit_name']) {
          //     message_modify = message_modify + " " + self.temp_ivt_recipe_detail['unit']['unit_name'];
          // }
          self.getApp().notify({ message: message_modify }, { type: "info" });
          self.clear_temp_ivt_recipe_detail();
          // self.calculate_net_amount();
          self.$el.find('#recipe_item_uid')[0].selectize.focus();
        } else {
          self.getApp().notify({ message: 'Xin mời chọn ' + notify_val }, { type: "warning" });
        }
      });
    },
    modify_detail: function () {
      var self = this;
      let detail_id = self.temp_ivt_recipe_detail['id'];
      console.log("detail_id", detail_id);
      if (!detail_id) { return false; }
      if (self.check_hang_hoa_modify_tontai(detail_id, self.temp_ivt_recipe_detail['item_uid'])) {
        self.getApp().notify({ message: 'Hàng hóa đã tồn tại!' }, { type: "warning" });
        return false;
      }
      // self.model_objects = self.model.get("recipe_details");

      for (let i = 0; i < self.model_objects.length; i++) {
        if (self.model_objects[i]?.id == detail_id) {
          self.model_objects[i].item_uid = self.temp_ivt_recipe_detail['item_uid'];
          self.model_objects[i].item = self.temp_ivt_recipe_detail['item'];
          self.model_objects[i].unit_uid = self.temp_ivt_recipe_detail['unit_uid'];
          self.model_objects[i].unit = self.temp_ivt_recipe_detail['unit'];
          self.model_objects[i].quantity = self.temp_ivt_recipe_detail.quantity;
          self.model_objects[i].error = self.temp_ivt_recipe_detail.error;
        }
      }
      self.model.set("recipe_details", self.model_objects);

      self.render_recipe_details();
      let message_modify = 'Chỉnh sửa thành công chỉ tiêu: ' + self.temp_ivt_recipe_detail['item_name'];
      if (!!self.temp_ivt_recipe_detail['item_id']) {
        message_modify = message_modify + " " + self.temp_ivt_recipe_detail['item_id'];
      }
      self.getApp().notify({ message: message_modify }, { type: "info" });
      self.clear_temp_ivt_recipe_detail();
      // self.calculate_net_amount();
      self.$el.find('#recipe_item_uid')[0].selectize.focus();
      return true;
    },
    control_recipe_details: function (reload_recipe_details = false) {
      var self = this;
      if (!self.inited_supplier) { return false; }
      self.model_objects = [];
      self.render_recipe_details();
      self.clear_temp_ivt_recipe_detail();

      self.$el.find('#recipe_item_uid')[0].selectize.clear();
      self.$el.find("#recipe_item_uid")[0].selectize.clearOptions();
      self.$el.find('#recipe_item_uid')[0].selectize.load(function (callback) {
        self.load_recipe_item('', callback);
      });

      self.$el.find('#recipe_unit_uid')[0].selectize.clear();
      self.$el.find("#recipe_unit_uid")[0].selectize.clearOptions();
      self.$el.find('#recipe_unit_uid')[0].selectize.load(function (callback) {
        self.load_recipe_unit('', callback);
      });

      // self.$el.find('#recipe_item_uid')[0].selectize.focus();
    },
    load_recipe_item: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } },
        { 'item_type_no': { '$eq': "MARTERIAL" } }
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
    selectize_recipe_item: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#recipe_item_uid").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "item_name",
        searchField: ["item_name", "item_id"],
        preload: true,
        placeholder: 'Chọn hàng hóa....',
        selectOnTab: true,

        load: function (query, callback) {
          self.load_recipe_item(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.item_name ? '<span class="ten">' + escape(item.item_name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.item_name ? '<div class=" float-left px-0 item_option_selectize">'
              + item.item_name + '</div>' : '');
            return '<div class=" px-2 border-bottom">' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#recipe_item_uid")[0].selectize.options[value];
          delete slt_obj["$order"];
          delete slt_obj["stt"];
          self.temp_ivt_recipe_detail['item_uid'] = value;
          self.temp_ivt_recipe_detail['item_no'] = slt_obj?.item_id;
          self.temp_ivt_recipe_detail['item_name'] = slt_obj?.item_name;

          let recipe_unit_uid = slt_obj["unit_uid"];
          if (!!recipe_unit_uid) {
            self.$el.find("#recipe_unit_uid")[0].selectize.addOption({
              id: recipe_unit_uid,
              unit_id: slt_obj?.unit?.unit_id,
              unit_name: slt_obj?.unit?.unit_name
            })
            self.$el.find("#recipe_unit_uid")[0].selectize.setValue(recipe_unit_uid);
          }
          // self.$el.find('#recipe_unit_uid')[0].selectize.clear();
          // self.$el.find("#recipe_unit_uid")[0].selectize.clearOptions();

          // self.$el.find('#recipe_unit_uid')[0].selectize.load(function (callback) {
          //   self.load_recipe_unit('', callback);
          // });

          self.$el.find("#quantity").focus();
        },
        onItemRemove: function () {
          self.temp_ivt_recipe_detail['item_uid'] = null;
          self.temp_ivt_recipe_detail['item_no'] = null;
          self.temp_ivt_recipe_detail['item_name'] = null;
        }
      });
    },
    load_recipe_unit: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];

      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'unit_id': { '$likeI': query } },
            { 'unit_name': { '$likeI': query } }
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
        "catalogs/ivt_unit?results_per_page=10&active=1" + extra_params +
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
    selectize_recipe_unit: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#recipe_unit_uid").selectize({
        maxItems: 1,
        valueField: "id",
        labelField: "unit_name",
        searchField: ["unit_name", "unit_id"],
        preload: true,
        placeholder: 'Chọn đơn vị tính....',
        selectOnTab: true,

        load: function (query, callback) {
          self.load_recipe_unit(query, callback);
        },
        render: {
          item: function (item, escape) {
            return '<div class="item">' +
              (item.unit_name ? '<span class="ten">' + escape(item.unit_name) + '</span>' : '') +
              '</div>';
          },
          option: function (item, escape) {
            var text = "";
            text = (item.unit_name ? '<div class=" float-left px-0 item_option_selectize">'
              + item.unit_name + '</div>' : '');
            return '<div class=" px-2 border-bottom">' + text + '</div>';
          }
        },
        onItemAdd: function (value, $item) {
          let slt_obj = self.$el.find("#recipe_unit_uid")[0].selectize.options[value];
          delete slt_obj["$order"];
          delete slt_obj["stt"];
          self.temp_ivt_recipe_detail['unit_uid'] = value;
          self.temp_ivt_recipe_detail['unit_no'] = slt_obj?.unit_id;
          self.temp_ivt_recipe_detail['unit_name'] = slt_obj?.unit_name;

          // self.$el.find('#quantity').focus().select();
        },
        onItemRemove: function () {
          self.temp_ivt_recipe_detail['unit_uid'] = null;
          self.temp_ivt_recipe_detail['unit'] = null;
          self.temp_ivt_recipe_detail['unit_no'] = null;
          self.temp_ivt_recipe_detail['unit_name'] = null;
        }
      });
    },
    get_temp_ivt_recipe_detail: function () {
      var self = this;
      this.temp_ivt_recipe_detail['id'] = !!this.$el.find('#ivt_gr_detail_id').val() ? this.$el.find('#ivt_gr_detail_id').val() : null;
      function calculate_value() {
        let quantity_value = parseFloat(self.$el.find('#quantity').val()) || 0;
        // let price_value = parseInt(self.$el.find('#price').val()) || 0;
        // let vat_value = parseInt(self.$el.find('#vat').val()) || 0;
        // if (vat_value > 100) { vat_value = 100 }
        // let price_without_vat_value = Math.ceil(price_value * (1 - vat_value / 100) * 100) / 100;
        // let net_amount = Math.ceil((quantity_value * price_value) * 100) / 100;
        self.temp_ivt_recipe_detail['quantity'] = quantity_value;
        self.temp_ivt_recipe_detail['error'] = 0;
      }
      calculate_value();
      return true;
    },
    clear_temp_ivt_recipe_detail: function () {
      var self = this;
      this.temp_ivt_recipe_detail = {};

      this.$el.find('#ivt_gr_detail_id').val(gonrin.uuid());
      this.$el.find('#quantity').val('');

      this.$el.find('#recipe_item_uid')[0].selectize.clear();

      self.$el.find('#recipe_unit_uid')[0].selectize.clear();
      self.$el.find("#recipe_unit_uid")[0].selectize.clearOptions();
      // self.controlSelectize();

      return true;
    },
    fill_input_ivt_po_detail: function (detail_object = {}) {
      var self = this;
      this.temp_ivt_recipe_detail = {};
      this.$el.find('#ivt_gr_detail_id').val(detail_object?.id);
      this.$el.find('#quantity').val(detail_object?.quantity);

      self.$el.find('#recipe_item_uid')[0].selectize.clear();
      self.$el.find("#recipe_item_uid")[0].selectize.clearOptions();

      this.$el.find('#recipe_item_uid')[0].selectize.addOption({
        id: detail_object?.item_uid,
        item_id: detail_object?.item_no,
        item_name: detail_object?.item_name
      });
      self.$el.find('#recipe_item_uid')[0].selectize.load(function (callback) {
        self.load_recipe_item('', callback);
      });
      this.$el.find('#recipe_item_uid')[0].selectize.setValue(detail_object?.item_uid);

      if (!!detail_object?.unit_uid) {
        this.$el.find('#recipe_unit_uid')[0].selectize.addOption({
          id: detail_object?.unit_uid,
          unit_id: detail_object?.unit_no,
          unit_name: detail_object?.unit_name
        });
        this.$el.find('#recipe_unit_uid')[0].selectize.setValue(detail_object?.unit_uid);
      }
      return true;
    },
    render_recipe_details: function () {
      var self = this;
      this.$el.find(this.table_id).find('table tbody').html('');
      this.$el.find(this.table_id).find('#no_res_grid').remove();
      let stt = 0;
      let list_item_uid = [];
      console.log("self.model_objects=====================================", self.model_objects);
      self.model_objects.forEach(function (detail_object, index) {
        self.appendHtml(stt, detail_object);
        if (!list_item_uid.includes(detail_object?.item_uid)) {
          stt = stt + 1;
        }
        list_item_uid.push(detail_object?.item_uid);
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
                message_delete = message_delete + (self.model_objects[i]["item_name"] ?? '');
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

        self.$el.find("#btn_add_recipe").attr("data-modify", "1").html('<i class="fas fa-cogs mr-1"></i> Sửa');
        let data_row = self.$el.find(this).data("row_data");
        self.fill_input_ivt_po_detail(data_row);
        self.$el.find('tr').removeClass("bg_modify");
        self.$el.find(this).closest('tr').addClass("bg_modify");
      });
    },
    appendHtml: function (index = null, detail_po_obj = {}) {
      var self = this;

      let detail_po_obj_html = `<tr class="align-middle" data-detail_objectid="${detail_po_obj?.item_name_uid ?? ''}">
              <td class="text-center" colspan="1">${index + 1}</td>
              <td class="" colspan="1">
                  <div class="clearfix">
                      ${detail_po_obj?.item_no ?? ''}
                  </div>
              </td>
              <td class="" colspan="1">
                  <div class="clearfix">
                      ${detail_po_obj?.item_name ?? ''}
                  </div>
              </td>
              <td class="" colspan="1">
                  <div class="clearfix text-right">
                      ${detail_po_obj?.unit_name ?? ''}
                  </div>
              </td>
              <td colspan="1">
                  <div class="text-right">
                      ${self.getApp().format_number(detail_po_obj?.quantity)}
                  </div>
              </td>    
              <td class="text-center" colspan="1">
                  <span style="color:red; font-size:1.5rem;" class="fas fi fa-trash hover-pointer hover-grow1" 
                      data-act="delete" data-detail_objectid="${detail_po_obj?.id ?? ''}"></span>
              </td>
          </tr>`;
      let trow_ = $(detail_po_obj_html).data("row_data", detail_po_obj);
      this.$el.find(this.table_id).find('table tbody').append(trow_);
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
    check_hang_hoa_modify_tontai: function (detail_id, hang_hoa_id) {
      if (!hang_hoa_id) {
        return true;
      }
      let ret_val = false;
      this.model_objects.forEach(element => {
        if (element?.item_uid == hang_hoa_id) {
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