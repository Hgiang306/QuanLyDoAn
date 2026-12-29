define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/SalarySchema.json");
  // var Helper = require("app/common/Helper");
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  let menu_template = require('text!app/menu/menu_payroll_view.html');
  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  var MenuView = require("app/menu/MenuView");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "salary",
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      // orderBy: [{ field: "ord", direction: "asc" }],
      fields: [
        { field: "stt", width: 30, label: gonrinApp().translate("ORD"), },
        {
          field: "employee_name", label: gonrinApp().translate("Employee"), width: 150,
          // template: function (rowData) {
          //   return rowData?.employee?.name || "-";
          // },
          template: function (rowData) {
            if (!!rowData && !!rowData?.employee) {
              let text = "";
              if (!!rowData?.employee?.code) {
                text = text + rowData.employee.code + ' - ';
              }
              if (!!rowData?.employee?.name) {
                text = text + rowData.employee.name;
              }
              if (!text) { text = "-"; }
              return '<div class="text-left">' + text + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        { field: "code", label: gonrinApp().translate("Code"), width: 150, },
        { field: "name", label: gonrinApp().translate("Name"), width: 150, },
        {
          field: "basic_salary", width: 150,
          label: `<div class="text-center">${gonrinApp().translate("Basic_Salary")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.basic_salary) {
              return '<div class="text-right">' + gonrinApp().format_number(rowData.basic_salary) + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "res_allowance", width: 150,
          label: `<div class="text-center">${gonrinApp().translate("Responsibility_Salary")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.res_allowance) {
              return '<div class="text-right">' + gonrinApp().format_number(rowData.res_allowance) + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "active", width: 70, label: `<div class="text-center">${gonrinApp().translate("Status")}</div>`,
          template: function (rowData) {
            if (!!rowData && rowData.active === true) {
              return `<div class="text-center text-success">Active</div>`;
            } else if (!!rowData && rowData.active === false) {
              return `<div class="text-center text-danger">Lock</div>`;
            }
            return `<div class="text-center">-</div>`;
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
      self.$el.find("#menu-container").html(menu_template);
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");

      this.registerEvents();
      // self.uiControl.filters = self.getFilterObj();
      self.applyBindings();
      return this;
    },
    registerEvents: function () {
      var self = this;

      new MenuView().register_button(self.$el);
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
      self.selectize_employee();
      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.$el.find("#employee_id")[0].selectize.clear();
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
          self.getCollectionElement().data("gonrin").filter(self.uiControl.filters, self.uiControl.extra_params);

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

    load_employee: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'employee_no': { '$likeI': query } },
            { 'email': { '$likeI': query } },
            { 'nick_name': { '$likeI': query } }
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
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          // console.log("response_user_compact================", response);
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_employee: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#employee_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Employee").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_employee(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.code) { text = text + item.code + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          self.filterObj['employee_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          self.filterObj['employee_id'] = null;
          self.reloadCollection();
        }
      });
    },
  });
});
