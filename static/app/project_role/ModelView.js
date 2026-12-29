define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/model.html");
  var schema = require("json!schema/ProjectRoleSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  // var PromotionStatusList = [
  //   { text: "Đang hoạt động", value: "active" },
  //   { text: "Đã gửi đi", value: "notified" },
  //   { text: "Đã sử dụng", value: "used" },
  //   { text: "Đã khoá", value: "locked" },
  //   { text: "Scanning", value: "waiting" },
  //   { text: "Log", value: "log" },
  //   { text: "Đã huỷ", value: "canceled" },
  // ];
  // var conponType = [
  //   { text: "Mã coupon", value: null },
  //   { text: "Voucher tiền mặt", value: "value" },
  // ];
  var currencyFormat = {
    symbol: "VNĐ", // default currency symbol is '$'
    format: "%v", // controls output: %s = symbol, %v = value (can be object, see docs)
    decimal: ",", // decimal point separator
    thousand: ".", // thousands separator
    precision: 0, // decimal places
    grouping: 3, // digit grouping (not implemented yet)
  };

  return Gonrin.ModelView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    onInit: true,
    collectionName: "project_role",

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
              self.model.destroy({
                success: function (model, response) {
                  self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                  // self.getApp().getRouter().navigate("OrganizationProv/collection");
                  self.getApp().getRouter().navigate(self.collectionName + "/collection");
                },
                error: function (model, xhr, options) {
                  self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                }
              });
              return;
            },
            visible: function () {
              // return false;
              return !!this.getApp().getRouter().getParam('id');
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
        loader.show();
        this.model.fetch({
          success: function (data) {
            loader.hide();
            self.applyBindings();
            // self.loadOnInit();
            self.switchUI();
          },
          error: function () {
            loader.hide();
            self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
          },
        });
      } else {
        self.applyBindings();
        // self.loadOnInit();
        self.switchUI();
      }
    },
    saveModel: function () {
      var self = this;
      // this.getApp().showloading();
      // if (!self.validateData()) {
      //     self.getApp().hideloading();
      //     return false;
      // }
      self.model.save(null, {
        success: function (model, respose, options) {
          // console.log("respose=====",model,respose,options);
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self.getApp().getRouter().navigate(self.collectionName + "/collection");
          self.getApp().hideloading();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "danger" });                                            
          };
          self.getApp().hideloading();
        }
      });
    },
    loadOnInit: function () {
      const self = this;
    },
    switchUI: function () {
      let self = this;
      self.$el.find(".switch input[id='is_active']").unbind("click").bind("click", function ($event) {
        if ($(this).is(":checked")) {
          self.model.set("is_active", 1);
        } else {
          self.model.set("is_active", 0);
        }
      });
      if (self.model.get("is_active") && parseFloat(self.model.get("is_active")) > 0) {
        self.$el.find(".switch input[id='is_active']").prop("checked", true);
        self.$el.find(".switch input[id='is_active']").html("dakjkjdsak");
      }
    },
  });
});
