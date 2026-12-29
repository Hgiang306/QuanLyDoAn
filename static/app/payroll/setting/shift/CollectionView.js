define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");
  var template = require("text!./tpl/collection.html"),
    schema = require("json!schema/ShiftSchema.json");
  // var Helper = require("app/common/Helper");
  // let FileHelper = require("app/common/FileHelper");
  var TemplateHelper = require("app/common/TemplateHelper");

  var nums_per_page_lst = require("json!app/constant/nums_per_page.json");
  var storejs = require("vendors/store");
  // var CustomFilterView = require("app/common/CustomFilterView");
  // var ReleaseVoucherDialogView = require("app/coupon/ReleaseVoucherDialogView");
  var is_active_bol_arr = require("json!app/constant/is_active_bol.json");
  var days_of_weeks_arr = require("json!app/constant/days_of_weeks.json");
  days_of_weeks_arr = days_of_weeks_arr.map(dow_obj => ({
    ...dow_obj, ...{ "text": gonrinApp().translate(dow_obj.text) }
  }));

  return Gonrin.CollectionView.extend({
    template: template,
    modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "shift",
    uiControl: {
      extra_params: {},
      pagination: {
        pageSize: 10,
        page: 1,
      },
      // orderBy: [{ field: "ord", direction: "asc" }],
      fields: [
        { field: "stt", width: 30, label: gonrinApp().translate("ORD"), },
        { field: "code", label: gonrinApp().translate("Code"), width: 100, },
        { field: "name", label: gonrinApp().translate("Name"), width: 150, },
        {
          field: "department_id", label: gonrinApp().translate("Department"), width: 150,
          template: function (rowData) {
            let text = "";
            if (!!rowData?.department_no) {
              text = text + rowData?.department_no + ' - ';
            }
            if (!!rowData?.department_name) {
              text = text + rowData?.department_name;
            }
            if (!text) { text = "-"; }
            return '<div class="text-left">' + text + '</div>';
          }
        },
        { field: "in_time", width: 80, label: gonrinApp().translate("In time"), },
        { field: "out_time", width: 80, label: gonrinApp().translate("Out time"), },
        { field: "unit_labor", width: 60, label: gonrinApp().translate("Unit"), }, 
        { field: "ordinal", width: 60, label: gonrinApp().translate("Ordinal"), },       
        {
          field: "days_of_weeks", width: 150,
          label: `<div class="text-center">${gonrinApp().translate("Days of weeks")}</div>`,
          template: function (rowData) {
            if (!!rowData && !!rowData?.days_of_weeks) {
              let rowData_days_of_weeks = rowData.days_of_weeks || [];
              let ret_text = '';
              for (let i = 0; i < days_of_weeks_arr.length; i++) {
                if (rowData_days_of_weeks.includes(days_of_weeks_arr[i]?.value) ||
                  rowData_days_of_weeks.includes(String(days_of_weeks_arr[i]?.value))) {
                  ret_text = ret_text + days_of_weeks_arr[i]?.text + ", ";
                }
              }
              if (!!ret_text) {
                ret_text = ret_text.slice(0, -2);
              }
              return '<div class="text-center text-dark">' + ret_text + '</div>';
            }
            return '<div class="text-center">-</div>';
          },
        },
        {
          field: "active", width: 70,
          label: `<div class="text-center">${gonrinApp().translate("Status")}</div>`,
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
      // self.$el.find('#title_collection').html("Danh mục Quy Trình Mẫu");

      this.registerEvents();
      // self.uiControl.filters = self.getFilterObj();
      self.applyBindings();
      return this;
    },
    registerEvents: function () {
      var self = this;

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

      self.selectize_department();
      self.selectize_designation();

      self.$el.find("#btn_create").click(function () {
        var path = self.collectionName + "/model";
        self.getApp().getRouter().navigate(path);
      });
      self.$el.find("#btn_refresh").click(function () {
        self.reloadCollection();
      });
      self.$el.find("#btn_clear_filter").click(function () {
        self.$el.find("#grid_search").val("");
        self.$el.find("#department_id")[0].selectize.clear();
        self.$el.find("#designation_id")[0].selectize.clear();
        self.uiControl.extra_params = {};
        self.filterObj = {};
        self.reloadCollection();
      });

      // self.$el.find("#nums_per_page").combobox({
      //   textField: "text",
      //   valueField: "value",
      //   dataSource: nums_per_page_lst,
      //   value: "10",
      // });
      // self.$el.find("#nums_per_page").on("change.gonrin", function (event) {
      //   self.uiControl.pagination.page = 1;
      //   self.uiControl.pagination.pageSize = event.value;
      //   self.reloadCollection();
      //   self.$el.find("#grid_search input").focus().select();
      // });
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

    load_department: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'department_no': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": { "$and": arr_filters },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/department?results_per_page=10" +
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
    selectize_department: function (input_id) {
      var self = this;
      var count = 0;
      var $select = self.$el.find("#department_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "department_no"],
        preload: true,
        placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Department").toLowerCase() + ' ...',
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_department(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.department_no) { text = text + item.department_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          // self.uiControl.extra_params['department_id'] = value;
          self.filterObj['department_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          // delete self.uiControl.extra_params['department_id'];
          self.uiControl.extra_params['department_id'] = null;
          self.reloadCollection();
        }
      });
    },

    load_designation: function (query = '', callback) {
      var self = this;
      var arr_filters = [
        { 'deleted': { '$eq': false } }
      ];
      if (!!query) {
        arr_filters.push({
          "$or": [
            { 'name_for_search': { '$likeI': query } },
            { 'designation_no': { '$likeI': query } }
          ]
        });
      }
      var query_filter = {
        "filters": { "$and": arr_filters },
        "order_by": [{ "field": "created_at", "direction": "asc" }]
      };
      let extra_params = '';
      var url =
        (self.getApp().serviceURL || "") + "/api/v1/designation?results_per_page=10" +
        extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
      $.ajax({
        url: url,
        type: "GET",
        dataType: "json",
        success: function (response) {
          callback(response.objects);
        },
        error: function () {
          callback();
        },
      });
    },
    selectize_designation: function (input_id) {
      var self = this;
      let placeholder_selectize = gonrinApp().translate("Choose") + " " +
        gonrinApp().translate("Designation").toLowerCase() + ' ...';
      var $select = self.$el.find("#designation_id").selectize({
        maxItems: 1,
        // maxItems: 20,
        // plugins: ["remove_button"],
        valueField: "id",
        labelField: "name",
        searchField: ["name", "name_for_search", "designation_no"],
        preload: true,
        placeholder: placeholder_selectize,
        selectOnTab: true,
        // delimiter: ",",
        // persist: false,
        load: function (query, callback) {
          self.load_designation(query, callback);
        },
        render: {
          item: function (item, escape) {
            let text = "";
            if (!!item.designation_no) { text = text + item.designation_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div class="item"><span class="name">' + text + '</span></div>';
          },
          option: function (item, escape) {
            let text = "";
            if (!!item.designation_no) { text = text + item.designation_no + ' - '; }
            if (!!item.name) { text = text + item.name; }
            return '<div><span class="px-1" style="font-size: 16px;">' + text + '</span></div>';
          }
        },
        onItemAdd: function (value, $item) {
          // self.uiControl.extra_params['designation_id'] = value;
          self.filterObj['designation_id'] = value;
          self.reloadCollection();
        },
        onItemRemove: function () {
          // delete self.uiControl.extra_params['designation_id'];
          self.uiControl.extra_params['designation_id'] = null;
          self.reloadCollection();
        }
      });
    },
  });
});
