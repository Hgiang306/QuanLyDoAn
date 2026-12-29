define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin"),
    template = require("text!./tpl/generate-voucher.html");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var schema = {
    coupon_code: {
      type: "string",
    },
    coupon_start_at: {
      type: "number",
      default: 1,
    },
    coupon_expire_at: {
      type: "string",
    },
    coupon_type: {
      type: "string",
    },
    // use_times: {
    //   type: "number",
    // },
    // used_at: {
    //   type: "number",
    // },
    reduced_value: {
      type: "string",
    },
    reduced_units: {
      type: "number",
      default: 1,
    },
    maximum_value: {
      type: "string",
    },
    order_id: {
      type: "string",
    },
    cancellation_period: {
      type: "number",
    },
    cancellation_reason: {
      type: "string",
    },
    status: {
      type: "string",
    },
  };

  var PromotionStatusList = [
    { text: "Đang hoạt động", value: "active" },
    { text: "Đã gửi đi", value: "notified" },
    { text: "Đã sử dụng", value: "used" },
    { text: "Đã khoá", value: "locked" },
    { text: "Scanning", value: "waiting" },
    { text: "Log", value: "log" },
    { text: "Đã huỷ", value: "canceled" },
  ];

  var conponType = [
    { text: "Mã coupon", value: null },
    { text: "Voucher tiền mặt", value: "value" },
  ];
  var reducedUnits = [
    { text: "Tiền", value: 0 },
    { text: "Phần trăm", value: 1 },
  ];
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
    collectionName: "coupon",
    uiControl: {
      fields: [
        {
          field: "coupon_code",
          textField: "text",
          valueField: "value",
        },
        {
          field: "coupon_start_at",
          textField: "text",
          valueField: "value",
        },
        {
          field: "coupon_expire_at",
          textField: "text",
          valueField: "value",
        },
        {
          field: "coupon_type",
          textField: "text",
          valueField: "value",
        },
        // {
        //   field: "use_times",
        //   textField: "text",
        //   valueField: "value",
        // },
        // {
        //   field: "used_at",
        //   textField: "text",
        //   valueField: "value",
        // },
        {
          field: "reduced_value",
          textField: "text",
          valueField: "value",
        },
        {
          field: "reduced_units",
          textField: "text",
          uicontrol: "combobox",
          valueField: "value",
          dataSource: reducedUnits,
        },
        {
          field: "maximum_value",
          textField: "text",
          valueField: "value",
        },
        {
          field: "order_id",
          textField: "text",
          valueField: "value",
        },
        {
          field: "cancellation_period",
          textField: "text",
          valueField: "value",
        },
        {
          field: "cancellation_reason",
          textField: "text",
          valueField: "value",
        },
        {
          field: "status",
          textField: "text",
          valueField: "value",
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
            label: '<i class="fab fa-buffer mr-1"></i> Phát hành',
            command: function () {
              let self = this;
              // if (!self.validate()) {
              //   return;
              // }
              $.alert({
                title: "Xác nhận",
                content: "Có chắc chắn tạo " + " mã voucher?",
                buttons: {
                  Cancel: {
                    btnClass: "btn btn-danger btn-md waves-effect waves-light",
                    action: function () {
                      return;
                    },
                  },
                  OK: {
                    btnClass: "btn btn-success btn-md waves-effect waves-light",
                    action: function () {
                      var data = self.model.toJSON();
                      loader.show("Chờ giây lát...");
                      $.ajax({
                        url: self.getApp().serviceURL + "/api/v1/coupon",
                        data: JSON.stringify(data),
                        type: "POST",
                        success: function (response) {
                          loader.hide();
                          self
                            .getApp()
                            .getRouter()
                            .navigate("coupon/collection");
                        },
                        error: function () {
                          loader.hide();
                        },
                      });
                    },
                  },
                },
              });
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
      self.applyBindings();
      self.loadOnInit();
      self.switchUI();

      this.model.on("change:limit", (event) => {
        if (self.model.get("limit") > 1) {
          self.$el.find("#coupon_contact_space").hide();
          self.model.set("contact_id", null);
          self.model.set("contact_no", null);
          self.model.set("contact_phone", null);
          self.model.set("contact_name", null);
        } else {
          self.$el.find("#coupon_contact_space").show();
        }
      });

      this.model.on("change:coupon_type", () => {
        self.model.set("value", 0);
        if (self.model.get("coupon_type") == "value") {
          self.$el.find("#coupon_value_space").show();
        } else {
          self.$el.find("#coupon_value_space").hide();
        }
      });
    },

    loadOnInit: function () {
      const self = this;
      self.$el.find("#expired_time").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          {
            value: "1d",
            text: "Hết ngày mai",
          },
          {
            value: "1w",
            text: "Sau 1 tuần",
          },
          {
            value: "2w",
            text: "Sau 2 tuần",
          },
          {
            value: "3w",
            text: "Sau 3 tuần",
          },
          {
            value: "1m",
            text: "Sau 1 tháng",
          },
          {
            value: "2w",
            text: "Sau 2 tháng",
          },
          {
            value: "3w",
            text: "Sau 3 tháng",
          },
          {
            value: "6w",
            text: "Sau 6 tháng",
          },
          {
            value: "1y",
            text: "Sau 365 ngày",
          },
          {
            value: "custom",
            text: "Khác",
          },
        ],
      });

      self.$el.find("#expired_time").on("change.gonrin", function (event) {
        if (event.target.value == "custom") {
          self.$el.find("#expired_time_picker_space").fadeIn();
          self.model.set("expired_time", null);
        } else {
          var value = event.target.value;
          self.$el.find("#expired_time_picker_space").fadeOut();
          var endOfToday = new Date();
          endOfToday.setHours(23, 59, 59, 999);
          var endOfTodayTimestamp = Helper.localToTimestamp(endOfToday);
          var deltaTime = null;
          switch (value.charAt(1)) {
            case "d":
              deltaTime = parseInt(value.charAt(0)) * 86400000;
              break;
            case "w":
              deltaTime = parseInt(value.charAt(0)) * (86400000 * 7);
              break;
            case "m":
              deltaTime = parseInt(value.charAt(0)) * (86400000 * 30);
              break;
            case "y":
              deltaTime = parseInt(value.charAt(0)) * (86400000 * 365);
              break;
            default:
              break;
          }
          self.model.set("expired_time", endOfTodayTimestamp + deltaTime);
        }
      });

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
        // position: 'bottom left',
        offset: 12,
        timepicker: true,
        dateTimeSeparator: " ",
        timeFormat: "hh:ii",
        autoclose: true,
        // callback events
        onSelect: function (datetime) {
          var timestamp = Helper.stringToTimestamp(datetime);
          self.model.set("expired_time", timestamp);
        },
        onShow: function (event) {},
        onHide: function (event) {},
      });
    },

    switchUI: function () {
      const self = this;

      self.$el
        .find(".switch input[id='vat_switch']")
        .unbind("click")
        .bind("click", function ($event) {
          if ($(this).is(":checked")) {
            self.model.set("vat", 10);
          } else {
            self.model.set("vat", 0);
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

    // validate: function () {
    //   const self = this;

    //   if (
    //     !parseInt(self.model.get("limit")) ||
    //     parseInt(self.model.get("limit")) <= 0
    //   ) {
    //     self.getApp().notify({
    //       title: "KHÔNG HỢP LỆ",
    //       message: "Số lượng voucher phát hành không hợp lệ.",
    //       type: "danger",
    //     });
    //     return false;
    //   }

    //   if (!self.model.get("promotion_id")) {
    //     self.getApp().notify({
    //       title: "KHÔNG HỢP LỆ",
    //       message: "Chọn chương trình khuyến mãi.",
    //       type: "danger",
    //     });
    //     return false;
    //   }

    //   if (!self.model.get("expired_time")) {
    //     self.getApp().notify({
    //       title: "KHÔNG HỢP LỆ",
    //       message: "Chọn thời gian hết hạn mã voucher.",
    //       type: "danger",
    //     });
    //     return false;
    //   }

    //   if (
    //     self.model.get("coupon_prefix") &&
    //     self.model.get("coupon_prefix").length > 4
    //   ) {
    //     self.getApp().notify({
    //       title: "KHÔNG HỢP LỆ",
    //       message: "Quá độ dài quy định của mã bắt đầu.",
    //       type: "danger",
    //     });
    //     return false;
    //   }
    //   return true;
    // },
  });
});
