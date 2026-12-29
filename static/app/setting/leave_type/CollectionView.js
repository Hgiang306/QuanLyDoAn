define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/LeaveTypeSchema.json");
  var Helper = require("app/common/Helper");
  let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  var SelectTypeDialogView = require('app/setting/leave_type/SelectTypeDialogView');
  let selectTypeDialogView = null;
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var SelectTypeDialogView = require("app/coupon/SelectTypeDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "leave_type",
    handleReloadCollection: null,
    // params: {
    //   $and: [
    //     { deleted: { $eq: false } },
    //     {
    //       $or: [
    //         { status: { $eq: "active" } },
    //         { status: { $eq: "notified" } }
    //       ],
    //     },
    //   ],
    // },
    // tools: [],
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1
      },
      selectedTrClass: "bg-transparent",
      orderBy: [{ field: "created_at", direction: "desc" }],
      fields: [
        { field: "stt", label: "#", width: "60px" },
        {
          field: "code", label: gonrinApp().translate("Code"), width: "150px",
          template: function (rowData) {
            return `<div style="min-width: 320px;" class="text-info">${rowData.code ? rowData.code : ""
              }</div>`;
          },
        },
        {
          field: "name", label: gonrinApp().translate("Name"), width: "350px",
          template: function (rowData) {
            return `<div style="min-width: 320px;" class="text-info">${rowData.name ? rowData.name : ""
              }</div>`;
          },
        },
        {
          field: "active", width: "105px", label: gonrinApp().translate("Status"),
          template: function (rowData) {
            return `${rowData.active ? "Active" : "Lock"}`;
          },
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = this.collectionName + '/model?id=' + event.rowId;
          this.getApp().getRouter().navigate(path);
          // Clipboard.copy(event.rowData.coupon_code);
          // this.getApp().notify({ message: "Copied '" + event.rowData.coupon_code + "'" }, { type: "success" });
        }
      },
      onRendered: function (event) {
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        if (totalRows > 0) {
          let fromRow = TemplateHelper.numberFormat(
            (this.collection.page - 1) * 15 + 1
          );
          let toRow = TemplateHelper.numberFormat(
            (this.collection.page - 1) * 15 + this.collection.length
          );
          this.$el.find("#tools_grid").css({ "font-size": "13px" });
          this.$el.find("#tools_grid").addClass("text-right text-primary");
          this.$el.find("#tools_grid").html(gonrinApp().translate("Display") + " " + fromRow + "-" +
            toRow + "/" + totalRows + " " + gonrinApp().translate("record"));
        }
      },
      refresh: true,
    },
    initialize: function () {
      // this.getApp().showloading();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ "placeholder": self.getApp().translate("Enter_keywords") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;
      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(setTimeout(function () {
            self.reloadCollection();
          }, 600));
          stored_val = $textEl.val();
        }
      });
      $textEl.unbind("keypress").bind("keypress", function (event) {
        let time_outs_lenght = time_outs.length;
        if (time_outs_lenght > 0) {
          for (let i = 0; i < time_outs_lenght; i++) {
            clearTimeout(time_outs[i]);
          }
        }
      });
      self.applyBindings();
      this.registerEvents();
      return this;
    },
    registerEvents: function () {
      var self = this;
      // self.$el.find('#btn_create').unbind("click").bind("click", function () {
      //   var path = self.collectionName + '/model';
      //   self.getApp().getRouter().navigate(path);
      // });

      self.$el.find("#btn_create").unbind("click").bind("click", function () {
        var selectTypeDialogView = new SelectTypeDialogView({
          viewData: {}
        });
        selectTypeDialogView.on("apply_type", function (event) {
          if (!event) { return false; }
          let path = self.collectionName + '/model?type=' + event;
          self.getApp().getRouter().navigate(path);
        });
        selectTypeDialogView.dialog({ "size": "small" });
      });

      // self.selectize_group_project();
      self.$el.find('#btn_refresh').unbind("click").bind("click", function () {
        self.reloadCollection();
      });
      self.$el.find('#btn_clear_filter').unbind("click").bind("click", function () {
        self.$el.find("#grid_search input").val('');
        // self.$el.find("#organization_id")[0].selectize.clear();
        self.filterObj = {};
        self.reloadCollection();
      });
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
    reloadCollection: function () {
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            "orderBy": self.uiControl.orderBy,
            "pagination": self.uiControl.pagination,
          };
          self.getCollectionElement().data('gonrin').options(page_options);
          self.getCollectionElement().data('gonrin').filter(self.uiControl.filters, self.uiControl.extra_params);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { "$and": [] };
      var search_name = self.$el.find("#grid_search").val().trim();
      if (!!search_name) {
        obj["$and"].push({
          "name_for_search": { "$likeI": self.getApp().convert_khongdau(search_name) }
        })
      }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          obj["$and"].push({
            [key]: { "$eq": element }
          })
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
  });
});
