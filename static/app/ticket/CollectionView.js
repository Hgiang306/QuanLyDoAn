define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/TaskSchema.json");
  // var Helper = require("app/common/Helper");
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  var list_priority = require("json!app/constant/TaskPriorities.json");
  var row_class_priority = [
    "text-danger",
    "text-danger",
    "text-warning",
    "text-primary",
    "text-primary",
  ];
  var row_class_status = [
    "text-primary",
    "text-dark",
    "text-warning",
    "text-success",
    "text-danger",
  ];
  var list_status_object = require("json!app/constant/TaskStatus.json");

  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "task",
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      fields: [
        {
          field: "name",
          label: " Name",
          width: 150,
        },
        {
          field: "priority",
          label: "Priority",
          width: 80,
          template: function (rowData) {
            if (!!rowData && !!rowData.priority) {
              let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                      <div class="${
                        row_class_priority[rowData.priority - 1 ?? 0]
                      }" style="margin-right: auto;">
                      ${list_priority[rowData.priority - 1 ?? 0].text}</div>
                  </div>`;

              return image;
            }
            return "-";
          },
        },
        {
          field: "acceptance_status",
          label: "Status",
          width: 80,
          template: function (rowData) {
            if (!!rowData && !!rowData.acceptance_status) {
              let image = `<div class="d-flex justify-content-between align-items-center flex-nowrap">
                      <div class="${
                        row_class_status[rowData.acceptance_status - 1 ?? 0]
                      }" style="margin-right: auto;">
                      ${
                        list_status_object[rowData.acceptance_status - 1 ?? 0]
                          .text
                      }</div>
                  </div>`;

              return image;
            }
            return "-";
          },
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = "ticket" + "/model?id=" + event.rowId;
          this.getApp().getRouter().navigate(path);
        }
      },

      selectedTrClass: "",

      onRendered: function (event) {
        // this.getApp().hideloading();
        let totalRows = TemplateHelper.numberFormat(this.collection.numRows);
        let fromRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + 1
        );
        let toRow = TemplateHelper.numberFormat(
          (this.collection.page - 1) * 15 + this.collection.length
        );
        this.$el.find("#tools_grid").css({ "font-size": "13px" });
        this.$el.find("#tools_grid").addClass("text-right text-primary");
        this.$el.find("#tools_grid").html(gonrinApp().translate("Show") + " " + fromRow + "-" +
          toRow + "/" + totalRows + " " + gonrinApp().translate("record"));
      },
    },
    initialize: function () {
      this.getApp().showloading();
      this.query = {};
    },
    render: function () {
      let self = this;
      self.handleReloadCollection = Date.now();
      self.filterObj = {};
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");
      self.$el.find("#grid_search").val("");
      self.$el.find("#grid_search").attr({ placeholder: self.getApp().translate("Enter_search_content") });
      let $textEl = self.$el.find("#grid_search");
      let time_outs = [];
      let stored_val = null;
      $textEl.unbind("keyup").bind("keyup", function (event) {
        if (stored_val !== $textEl.val()) {
          time_outs.push(
            setTimeout(function () {
              self.reloadCollection();
            }, 600)
          );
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

      self.$el.find("#btn_create").click(function () {
        var path = "ticket" + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.$el.find("#group_project_id")[0].selectize.clear();
        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      self.$el.find("#nums_per_page").combobox({
        textField: "text",
        valueField: "value",
        dataSource: nums_per_page_lst,
        value: "10",
      });
      self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
        self.uiControl.pagination.page = 1;
        self.uiControl.pagination.pageSize = event.value;
        self.reloadCollection();
        self.$el.find("#grid_search input").focus().select();
      });
      self.getApp().hideloading();
    },
    reloadCollection: function () {
      // handleReloadCollection
      var self = this;
      if (Date.now() - self.handleReloadCollection > 300) {
        setTimeout(() => {
          self.uiControl.filters = self.getFilterObj();
          let page_options = {
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };

          self.getCollectionElement().data("gonrin").options(page_options);
          self
            .getCollectionElement()
            .data("gonrin")
            .filter(self.uiControl.filters, self.uiControl.extra_params);

          let curr_options = {
            filters: self.uiControl.filters,
            orderBy: self.uiControl.orderBy,
            pagination: self.uiControl.pagination,
          };
          let project_coll_options_stringtify = JSON.stringify(curr_options);
          storejs.set("PROJECT_COLL_OPTIONS", project_coll_options_stringtify);
        }, 150);
        self.handleReloadCollection = Date.now();
      }
    },
    getFilterObj: function () {
      var self = this;
      var obj = { $and: [] };
      var search_name = self.$el.find("#grid_search").val().trim();
      if (!!search_name) {
        obj["$and"].push({
          $or: [
            {
              name: {
                $likeI: self.getApp().convert_khongdau(search_name),
              },
            },
          ],
        });
      }
      for (const key in self.filterObj) {
        if (Object.hasOwnProperty.call(self.filterObj, key)) {
          const element = self.filterObj[key];
          obj["$and"].push({
            [key]: { $eq: element },
          });
        }
      }
      if (obj["$and"].length == 0) {
        obj = null;
      }
      return obj;
    },
  });
});
