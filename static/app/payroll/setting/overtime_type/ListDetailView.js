define(function (require) {
  "use strict";
  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');

  var template = require('text!./tpl/collection.html');
  // var schema = require("json!schema/CheckInOutSchema.json");
  // var Helper = require("app/common/Helper");
  var TemplateHelper = require("app/common/TemplateHelper");
  var AttendanceLogCollectionView = require("app/payroll/setting/attendance_log/CollectionView");
  var ModelView = require('app/payroll/setting/attendance_log/ModelView');

  var list_detail_model_template = require('text!./tpl/list_detail_model.html');
  return AttendanceLogCollectionView.extend({
    template: template,
    // modelSchema: schema,
    urlPrefix: "/api/v1/",
    collectionName: "attendance_log",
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
          template: function (rowData) {
            return rowData?.employee?.name || "-";
          },
        },
        {
          field: "attendance_device_name", label: gonrinApp().translate("Attendance_Device"), width: 150,
          template: function (rowData) {
            return rowData?.attendance_device?.name || "-";
          },
        },
        {
          field: "log_type", label: "Event type", width: 60,
          template: function (rowData) {
            if (!!rowData && rowData.log_type === 1) {
              return `<div class="text-center text-success">IN</div>`;
            } else if (!!rowData && rowData.log_type === 2) {
              return `<div class="text-center text-danger">OUT</div>`;
            } else if (!!rowData && rowData.log_type === 3) {
              return `<div class="text-center text-danger">LUNCH IN</div>`;
            } else if (!!rowData && rowData.log_type === 4) {
              return `<div class="text-center text-danger">LUNCH OUT</div>`;
            }
            return `<div class="text-center">-</div>`;
          },
        },
        {
          field: "log_at", width: 100, label: '<div class="text-center">Event time</div>',
          template: function (rowData) {
            if (!!rowData && !!rowData.log_at) {
              return '<div class="text-dark text-center">' + moment.unix(parseInt(rowData.log_at) ?? 0).format("DD/MM/YYYY HH:mm") + '</div>';
            }
            return '<div class="text-center">-</div>';
          }
        },
        {
          field: "active", width: 70, label: `<div class="text-center">Status</div>`,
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
        const self = this;
        self.$el.find("#detail_container").remove();
        if (event.rowId) {
          // var path = this.collectionName + "/model?id=" + event.rowId;
          // this.getApp().getRouter().navigate(path);
          let DetailView = ModelView.extend({
            template: list_detail_model_template,
          });
          var detailView = new DetailView();
          detailView.model.set("id", event.rowId);
          detailView.render();
          let detail_el = $(`<div class="col-md-7 col-12 p-3" style="border-left: 0.5px solid #151515;" 
            id="detail_container"> </div>`).append(detailView.$el);
          self.$el.find("#grid_container").append(detail_el);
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

    register_custom_events: function () {
      var self = this;
    },
    register_additional_events: function () {
      var self = this;
    },


  });
});





