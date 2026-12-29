define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/JobSchema.json");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "job",

    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      fields: [
        {
          field: "potential_name",
          label: "Posting Title",
          width: 300,
          template: function (rowData) {
            return rowData.potential_name || "-";
          },
        },
        {
          field: "closing_date",
          label: "Target Date",
          width: 300,
          template: function (rowData) {
            if (!!rowData && !!rowData.closing_date) {
              return (
                '<div  style="min-width: 150px">' +
                moment
                  .unix(parseInt(rowData.closing_date) ?? 0)
                  .format("DD/MM/YYYY") +
                "</div>"
              );
            }
            return "-";
          },
        },
        // {
        //   field: "status",
        //   label: "Job Opening Status",
        //   width: 300,
        //   template: function (rowData) {
        //     console.log("rowData:", rowData);

        //     // return rowData.roles || "-";
        //   },
        // },

        {
          field: "location_name",
          label: "City",
          width: 300,
          template: function (rowData) {
            console.log("rowData:", rowData);

            return rowData.location_name || "-";
          },
        },
      ],
      onRowClick: function (event) {
        if (event.rowId) {
          var path = this.collectionName + "/model?id=" + event.rowId;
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
        this.$el
          .find("#tools_grid")
          .html(
            "Hiển thị " + fromRow + "-" + toRow + "/" + totalRows + " bản ghi"
          );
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

      // self.selectize_group();
      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_history").click(function () {
        var path = "/employee/employee_change_history";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        // self.$el.find("#organization_id")[0].selectize.clear();
        self.$el.find("#group_project_id")[0].selectize.clear();
        // self.$el.find("#member_id")[0].selectize.clear();
        // self.$el.find('input')[0].selectize.clear();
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

      self.$el.find('#btn_export_excel').unbind("click").bind("click", function () {
        let url = (self.getApp().serviceURL || "") + self.urlPrefix + self.collectionName +
          "?excel=true&results_per_page=10000";
        window.open(url, "_blank");
      });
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
              name_for_search: {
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
    fillFilterObj: function () {
      var self = this;
      let project_coll_options_stringtify = storejs.get("PROJECT_COLL_OPTIONS");
      console.log(
        "project_coll_options_stringtify=========",
        project_coll_options_stringtify
      );
      let project_coll_options = JSON.parse(project_coll_options_stringtify);
      self.uiControl.filters = project_coll_options["filters"];
      self.uiControl.orderBy = project_coll_options["orderBy"];
      self.uiControl.pagination = project_coll_options["pagination"];

      if (!!project_coll_options["pagination"]) {
        if (!!project_coll_options["pagination"]["pageSize"]) {
          self.$el
            .find("#nums_per_page")
            .data("gonrin")
            .setValue(project_coll_options["pagination"]["pageSize"]);
        }
      }
      if (
        !!project_coll_options["filters"] &&
        !!project_coll_options["filters"]["$and"]
      ) {
        for (
          let i = 0, len = project_coll_options["filters"]["$and"].length;
          i < len;
          i++
        ) {
          const element = project_coll_options["filters"]["$and"][i];

          if (!!element["trang_thai"]) {
            self.$el
              .find("#trang_thai")
              .data("gonrin")
              .setValue(element["trang_thai"]["$eq"]);
            continue;
          }
        }
      }
    },
  });
});
