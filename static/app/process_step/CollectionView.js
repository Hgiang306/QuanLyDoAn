define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/ProcessStepSchema.json");
  var Helper = require("app/common/Helper");
  let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "process_step",
    // params: {
    //   $and: [
    //     { deleted: { $eq: false } },
    //     {
    //       $or: [
    //         { status: { $eq: "active" } },
    //         { status: { $eq: "notified" } },
    //         { status: { $eq: "used" } },
    //         { status: { $eq: "locked" } },
    //         { status: { $eq: "log" } },
    //         { status: { $eq: "scanning" } },
    //       ],
    //     },
    //   ],
    // },
    // tools: [],
    uiControl: {
      selectedTrClass: "bg-transparent",
      orderBy: [{ field: "created_at", direction: "desc" }],
      fields: [
        {
          field: "stt",
          label: "#",
          width: "60px"
        },
        {
          field: "code",
          label: "Mã Dự án",
          width: "150px",
          template: function (rowData) {
            return `<a class="tbl-link text-primary" href="#group_project/model?id=${rowData.id
              }"><div style="min-width: 320px;">${rowData.code ? rowData.code : ""
              }</div></a>`;
          },
        },
        {
          field: "name",
          label: "Tên Dự án",
          width: "250px",
          template: function (rowData) {
            return `<a class="tbl-link text-primary" href="#group_project/model?id=${rowData.id
              }"><div style="min-width: 320px;">${rowData.name ? rowData.name : ""
              }</div></a>`;
          },
        },
        {
          field: "is_active",
          label: "Trạng Thái",
          width: "105px",
          template: function (rowData) {
            return `${rowData.is_active ? "Hoạt động" : "Khóa"}`;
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
      // loader.show();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.applyBindings();   this.registerEvents();
      return this;
    },
    registerEvents: function () {
      var self = this;
      self.$el.find('#btn_create').click(function () {
        var path = self.collectionName + '/model';
        self.getApp().getRouter().navigate(path);
      });

      // self.selectize_organization();

      // self.$el.find('#button_refresh').click(function () {
      //   self.reloadCollection();
      // });
      // self.$el.find('#clear_filter').click(function () {
      //   self.$el.find("#grid_search input").val('');
      //   self.$el.find("#organization_id")[0].selectize.clear();
      //   self.filterObj = {};
      //   self.reloadCollection();
      // });
      // self.$el.find('#nums_per_page').combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: nums_per_page_lst,
      //   value: "10"
      // });
      // self.$el.find('#nums_per_page').on('change.gonrin', function (event) {
      //   self.uiControl.pagination.page = 1;
      //   self.uiControl.pagination.pageSize = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search input").focus().select();
      // });
    },

  });
});
