define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/model.html");
  var schema = require("json!schema/ProcessStepSchema.json");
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
    collectionName: "process_step",
    // uiControl: {
    //   fields: [
    //     {
    //       field: "promotion_id",
    //       uicontrol: "ref",
    //       textField: "promotion_name",
    //       valueField: "id",
    //       selectionMode: "single",
    //     },
    //     {
    //       field: "coupon_type",
    //       uicontrol: "combobox",
    //       textField: "text",
    //       valueField: "value",
    //       dataSource: conponType,
    //     },
    //     {
    //       field: "workstation_id",
    //       uicontrol: "ref",
    //       textField: "workstation_name",
    //       valueField: "id",
    //       selectionMode: "single",
    //     },
    //     {
    //       field: "value",
    //       uicontrol: "currency",
    //       currency: currencyFormat,
    //       cssClass: "text-right",
    //     },
    //   ],
    // },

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

    /**
     *
     */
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
            self
              .getApp()
              .notify(
                { message: "Lỗi hệ thống, vui lòng thử lại sau." },
                { type: "danger" }
              );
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
      // let end_date_val = self.$el.find('#end_date').val()
      // self.model.set("end_date",end_date_val);
      self.model.save(null, {
        success: function (model, respose, options) {
          // console.log("respose=====",model,respose,options);
          self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
          self
            .getApp()
            .getRouter()
            .navigate(self.collectionName + "/collection");
          self.getApp().hideloading();
        },
        error: function (model, xhr, options) {
          try {
            self.getApp().notify(xhr.responseJSON.message);
          } catch (err) {
            self
              .getApp()
              .notify(
                { message: "Có lỗi xảy ra, vui lòng thử lại sau" },
                { type: "danger" }
              );
          }
          self.getApp().hideloading();
        },
      });
    },

    loadOnInit: function () {
      const self = this;

      switch (this.model.get("status")) {
        case "active":
          self.$el
            .find(".coupon-status-text")
            .html(
              `<span style="color: #5cb85c; border: 1px solid #5cb85c; border-radius: 3px; padding: 4px 8px;">Đang hoạt động</span>`
            );
          break;
        case "used":
          self.$el
            .find(".coupon-status-text")
            .html(
              `<span style="color: #a94442; border: 1px solid #a94442; border-radius: 3px; padding: 4px 8px;">Đã sử dụng</span>`
            );
          break;
        case "locked" || "canceled":
          self.$el
            .find(".coupon-status-text")
            .html(
              `<span style="color: #8a8a8a; border: 1px solid #8a8a8a; border-radius: 3px; padding: 4px 8px;">Đã bị khoá</span>`
            );
          break;
        default:
          self.$el
            .find(".coupon-status-text")
            .html(
              `<span style="color: #8a8a8a; border: 1px solid #8a8a8a; border-radius: 3px; padding: 4px 8px;"></span>`
            );
          break;
      }

      $("#expired_time_picker").datepicker({
        // additional CSS class
        classes: "",
        // language
        language: "vi",
        // start date
        startDate: new Date(),
        // custom date format
        dateFormat: "dd/mm/yyyy",
        // position
        position: "bottom left",
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestampSecond(datetime);
          self.model.set("coupon_expire_at", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
      var couponExpireTime = Helper.timestampToObject(
        self.model.get("coupon_expire_at")
      );
      if (couponExpireTime) {
        $("#expired_time_picker")
          .datepicker()
          .data("datepicker")
          .selectDate(
            new Date(
              couponExpireTime.years,
              couponExpireTime.months,
              couponExpireTime.date,
              couponExpireTime.hours,
              couponExpireTime.minutes,
              couponExpireTime.seconds
            )
          );
      }

      if (this.model.get("coupon_type") == "value") {
        self.$el.find("#coupon_value_space").show();
      }
      this.model.on("change:coupon_type", () => {
        self.model.set("value", 0);
        if (self.model.get("coupon_type") == "value") {
          self.$el.find("#coupon_value_space").show();
        } else {
          self.$el.find("#coupon_value_space").hide();
        }
      });
    },

    switchUI: function () {
      const self = this;

      self.$el
        .find(".switch input[id='is_active']")
        .unbind("click")
        .bind("click", function ($event) {
          if ($(this).is(":checked")) {
            self.model.set("is_active", true);
          } else {
            self.model.set("is_active", false);
          }
        });
      if (self.model.get("vat") && parseFloat(self.model.get("vat")) > 0) {
        self.$el.find(".switch input[id='vat_switch']").prop("checked", true);
      }

      self.$el
        .find(".switch input[id='without_condition_switch']")
        .unbind("click")
        .bind("click", function ($event) {
          if ($(this).is(":checked")) {
            self.model.set("without_condition", true);
          } else {
            self.model.set("without_condition", false);
          }
        });
      if (self.model.get("without_condition") == true) {
        self.$el
          .find(".switch input[id='without_condition_switch']")
          .prop("checked", true);
      }
    },
  });
});
