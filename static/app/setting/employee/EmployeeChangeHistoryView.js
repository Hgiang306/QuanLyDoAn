define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/employee_change_history.html"),
    schema = require("json!schema/EmployeeChangeHistorySchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");

  var DetailDialogView = require('app/setting/employee/employee_change_history/DetailDialogView');

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "employee_change_history",

    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      fields: [
        { field: "stt", label: "#", width: 20 },
        {
          field: "employee_no",
          label: "Employee ID",
          width: 150,
        },
        {
          field: "employee_name",
          label: "Employee Name",
          width: 150,
        },
        {
          field: "report_to_employee_name",
          label: "Report Manager",
          width: 150,
        },
        {
          field: "department_no",
          label: "Department Name",
          width: 150,
        },
        {
          field: "location_name",
          label: "Location Name",
          width: 150,
        },
        {
          field: "change_at", width: 150, label: '<div class="text-center">Change At</div>',
          template: function (rowData) {
            if (!!rowData && !!rowData.change_at) {
              return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.change_at) ?? 0).format("DD/MM/YYYY") + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
      ],
      onRowClick: function (event) {
        var self = this;
        if (event.rowId) {
          let detailDialogView = new DetailDialogView({
            viewData: {
              "id": event.rowId
            }
          });
          detailDialogView.on("save_model", function (event) {
            console.log("detailDialogView=================================", event);
          });
          detailDialogView.dialog();
          self.close();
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
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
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
