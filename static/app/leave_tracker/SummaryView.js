define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/summary.html'),
        schema = require('json!schema/LeaveRequestSchema.json');
    var MenuView = require('app/leave_tracker/MenuView');
    var ModelDialogView = require('app/leave_tracker/leave_request/ModelDialogView');
    // var StepDialogView = require('app/project_process/project_process_step/ModelDialogView');    
    // var TaskDialogView = require('app/task/ModelDialogView');

    // var MembersView = require('./MembersView');
    // var list_status = require('json!app/constant/TaskStatus.json');
    // var background_colors = ['#f8f9fa', '#ffcc00', '#51cc8a', "#2059df", '#f15281'];
    // var line_height = ['25px', '30px', '27px', '25px', '22px', '20px'];
    // var line_height = { "1": '20px', "2": '22px', "3": '25px', "4": '27px', "5": '30px' };
    let icon_ = `<svg class="icon icon-xxl">
        <path d="M16.09 11.283a6.15 6.15 0 0 1 2.949.745V5.273c0-.657-.3-1.232-.77-1.62v-.017h-.032a2.107 2.107 0 0 0-1.32-.478h-2.884A1.701 1.701 0 0 0 12.429 2h-2.9c-.737 0-1.377.47-1.604 1.158H5.122A2.117 2.117 0 0 0 3 5.273v14.45c0 1.167.948 2.123 2.122 2.123h6.586a6.164 6.164 0 0 1-1.806-4.374 6.188 6.188 0 0 1 6.188-6.189Z"
            fill="#0088FF"></path>
        <path d="M16.025 7.646h-4.966c-.283 0-.51.251-.51.567 0 .316.227.567.51.567h4.966c.283 0 .51-.251.51-.567 0-.316-.227-.567-.51-.567Z"
            fill="#fff" stroke="#fff" stroke-width="0.5"></path>
        <path  d="M9.544 3.54c-.08 0-.146.064-.146.153v.697c0 .08.065.154.146.154h2.9c.081 0 .146-.065.146-.154v-.697c0-.081-.065-.154-.146-.154h-2.9Z"
            fill="#fff"></path>
        <path  d="M8.72 7.24a.391.391 0 0 0-.544 0L6.451 8.894l-.656-.631a.391.391 0 0 0-.543 0 .349.349 0 0 0 0 .518l.932.891c.073.073.17.105.275.105a.406.406 0 0 0 .276-.105L8.727 7.76a.37.37 0 0 0-.008-.518ZM8.72 11.996a.391.391 0 0 0-.544 0L6.46 13.64l-.664-.632a.391.391 0 0 0-.543 0 .349.349 0 0 0 0 .519l.932.891c.073.073.17.105.275.105a.406.406 0 0 0 .276-.105l1.992-1.912c.138-.13.138-.364-.008-.51Z"
            fill="#fff" stroke="#fff" stroke-width="0.5"></path>
        <path  d="M16.171 12.798a4.598 4.598 0 0 0-4.6 4.6A4.598 4.598 0 0 0 16.17 22a4.598 4.598 0 0 0 4.601-4.601 4.603 4.603 0 0 0-4.6-4.601Zm2.277 6.278h-2.471c-.438 0-.786-.365-.786-.818V15.52c0-.454.357-.819.786-.819.43 0 .786.365.786.819v1.911h1.685c.437 0 .785.365.785.819 0 .453-.356.826-.785.826Z"
            fill="#0088FF"></path>
    </svg>`;

    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "leave_request",
        pathCollectionName: "leave/summary/data",
        card_container: "#card_container",
        gantt_data: [],
        tools: [],
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            self.gantt_data = [];
            self.filterObj = {};

            let currentUser = self.getApp().currentUser;
            let current_user_id = currentUser?.id ?? '';
            console.log("currentUser==================", current_user_id, currentUser);
            document.cookie = "X-USER-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
            document.cookie = "X-USER-ID=" + current_user_id;
            self.fetch_data();

            self.registerEvents();
            self.registerMenu();
        },
        fetch_data: function () {
            var self = this;
            let ajax_url = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName;
            $.ajax({
                url: ajax_url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    console.log("response--------------", response);
                    self.render_card(response);
                },
                error: function () {

                    console.log("error--------------");
                },
            });
        },
        registerEvents: function () {
            var self = this;
            // self.init_gantt_chart();
            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Enter search content by project name" });
            let $textEl = self.$el.find("#grid_search input");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.fetchPlanData();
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

            self.$el.find('#btn_create').click(function () {
                var modelDialogView = new ModelDialogView({
                    viewData: {
                        // "id": event.rowId,
                        // "project_id": self.getApp().getRouter().getParam("project_id")
                    }
                });
                modelDialogView.dialog();
            });
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            // menuView.model.set("id", this.getApp().getRouter().getParam("id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#summary")

        },
        render_card: function (data = []) {
            var self = this;
            self.$el.find(self.card_container).empty();
            for (let i = 0; i < data.length; i++) {
                let html_ = `<div class="col-sm-6 col-md-2">
                    <div class="card">
                        <div class="card-body">
                            <div class="text-medium-emphasis text-center mb-4">${icon_}</div>
                            <div class="text-medium-emphasis text-uppercase fw-semibold">
                            ${data[i]?.leave_type_name ?? ""}</div>
                            <div class="progress progress-thin mt-3 mb-0">
                                <div class="progress-bar bg-success" role="progressbar" style="width: 25%" aria-valuenow="25"
                                    aria-valuemin="0" aria-valuemax="100"></div>
                            </div>
                            <div class=""><span>Available: <b class="">-</b></span></div>
                            <div class=""><span>Booked: <b>${data[i]?.booked ?? "-"}</b></span></div>
                        </div>
                    </div>
                </div>`;
                self.$el.find(self.card_container).append(html_);
            }
        },
    });
});