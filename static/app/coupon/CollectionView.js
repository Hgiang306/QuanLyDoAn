define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/CouponSchema.json");
  var Helper = require("app/common/Helper");
  let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var CustomFilterView = require("app/common/CustomFilterView");
  var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "coupon",
    params: {
      $and: [
        { deleted: { $eq: false } },
        {
          $or: [
            { status: { $eq: "active" } },
            { status: { $eq: "notified" } },
            { status: { $eq: "used" } },
            { status: { $eq: "locked" } },
            { status: { $eq: "log" } },
            { status: { $eq: "scanning" } },
          ],
        },
      ],
    },
    tools: [],
    uiControl: {
      selectedTrClass: "bg-transparent",
      orderBy: [{ field: "created_at", direction: "desc" }],
      fields: [
        {
          field: "coupon_code",
          label: "Mã coupon",
          width: "150px",
          template: function (rowData) {
            return `<a class="tbl-link text-primary" href="#coupon/model?id=${rowData.id
              }"><div style="min-width: 320px;">${rowData.coupon_code ? rowData.coupon_code : ""
              }</div></a>`;
          },
        },
        {
          field: "coupon_type",
          label: "Loại coupon",
          width: "105px",
          template: function (rowData) {
            return `${rowData.coupon_type ? rowData.coupon_type : ""}`;
          },
        },
        {
          field: "used_at",
          label: "T.điểm sử dụng",
          template: function (rowData) {
            return `<div style="min-width: 150px">${rowData.used_at
              ? Helper.setDatetime(rowData.used_at, {
                format: "DD/MM/YYYY HH:mm",
              })
              : ""
              }</div>`;
          },
        },
        {
          field: "coupon_expire_at",
          label: "Ngày hết hạn",
          template: function (rowData) {
            if (rowData && rowData.coupon_expire_at) {
              return `<div style="min-width: 130px">${Helper.setDatetime(
                rowData.coupon_expire_at,
                { format: "DD/MM/YYYY HH:mm" }
              )}</div>`;
            } else {
              return '<span class="text-warning">Không có thời gian</span>';
            }
          },
        },
        // {
        //   field: "deleted",
        //   label: "STA",
        //   width: "50px",
        //   template: function (rowData) {
        //     var html = "";
        //     if (rowData && rowData.deleted) {
        //       html =
        //         '<div class="text-center text-danger"><i class="fas fa-times-circle"></i></div>';
        //     } else {
        //       if (rowData && rowData.status == "log") {
        //         html =
        //           '<div class="text-center text-secondary"><i class="fas fa-history"></i></div>';
        //       } else if (rowData && rowData.status == "scanning") {
        //         html =
        //           '<div class="text-center text-warning"><i class="fas fa-spinner"></i></div>';
        //       } else if (rowData && rowData.status == "locked") {
        //         html =
        //           '<div class="text-center text-danger"><i class="fas fa-lock" title="Đã bị khoá"></i></div>';
        //       } else if (rowData && rowData.status == "used") {
        //         html =
        //           '<div class="text-center text-secondary"><i class="fas fa-power-off" title="Đã sử dụng"></i></div>';
        //       } else if (rowData && rowData.status == "notified") {
        //         html =
        //           '<div class="text-center text-success"><i class="fas fa-bullhorn" title="Đã gửi đi"></i></div>';
        //       } else if (rowData && rowData.status == "active") {
        //         html =
        //           '<div class="text-center text-success"><i class="fas fa-check-circle" title="Đang hoạt động"></i></div>';
        //       }
        //     }
        //     return html;
        //   },
        // },
        {
          field: "status",
          label: "Trạng Thái",
          width: "105px",
          template: function (rowData) {
            return `${rowData.status ? rowData.status : ""}`;
          },
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          // var path = this.collectionName + '/model?id=' + event.rowId;
          // this.getApp().getRouter().navigate(path);
          // Clipboard.copy(event.rowData.coupon_code);
          // this.getApp().notify({ message: "Copied '" + event.rowData.coupon_code + "'" }, { type: "success" });
        }
      },
      onRendered: function (event) {
        loader.hide();
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        let fromRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + 1
        );
        let toRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + this.collection.length
        );
        this.$el.find("#tools_grid").css({ "font-size": "13px" });
        this.$el.find("#tools_grid").addClass("text-right text-primary");
        this.$el
          .find("#tools_grid")
          .html(
            "Hiển thị " + fromRow + "-" + toRow + "/" + totalRows + " bản ghi"
          );
      },
      refresh: true,
    },
    initialize: function () {
      loader.show();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.applyBindings();
      self.subscribeEvents();
    },

    subscribeEvents: function () {
      let self = this;
      self.$el.find("#filter_coupon").unbind("change").bind("change", (event) => {
        self.changeFilter(
          "coupon_code",
          "$like",
          event.target.value && event.target.value.trim()
            ? event.target.value.toUpperCase()
            : null
        );
        self.uiControl.filters = self.query;
        self.applyBindings();
        loader.show();
      });

      self.$el.find("#filter_contact_phone").unbind("change").bind("change", (event) => {
        self.changeFilter("contact_phone", "$like", event.target.value);
        self.uiControl.filters = self.query;
        self.applyBindings();
        loader.show();
      });
      self.$el.find("#status_selection").on("change.gonrin", function (event) {
        self.changeFilter("status", "$eq", event.target.value);
        self.uiControl.filters = self.query;
        self.applyBindings();
        loader.show();
      });
      self.$el.find("#status_selection").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          { text: "Tất cả", value: null },
          { text: "Đang hoạt động", value: "active" },
          { text: "Đã sử dụng", value: "used" },
          { text: "Đã xoá", value: "deleted" },
        ],
      });

      self.$el.find("#btn_create").on("click.gonrin", function (event) {
        self.getApp().getRouter().navigate("coupon/generate");
      });

      self.$el
        .find("#btn_export_excel")
        .unbind("click")
        .bind("click", () => {
          loader.show();
          $.ajax({
            type: "POST",
            url: self.getApp().serviceURL + "/api/v1/coupon/export",
            data: JSON.stringify(self.query),
            success: function (response) {
              loader.hide();
              if (response && response.url) {
                FileHelper.downloadFile(response.url);
              }
            },
            error: function (xhr) {
              loader.hide();
            },
          });
        });
    },

    changeFilter: function (key, operator, value) {
      const self = this;

      if (
        !self.query ||
        !self.query["$and"] ||
        !Array.isArray(self.query["$and"])
      ) {
        self.query = {
          $and: [],
        };
      }
      let flag = false;
      self.query["$and"].forEach((ele, idx) => {
        if (ele[key] && ele[key][operator]) {
          flag = true;
          if (value) {
            self.query["$and"][idx][key][operator] = value;
          } else {
            self.query["$and"].splice(idx, 1);
          }
        }
      });
      if (flag === false) {
        if (value) {
          let obj = {};
          obj[key] = {};
          obj[key][operator] = value;
          self.query["$and"].push(obj);
        }
      }
    },
  });
});
