define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/detail_dialog.html'),
        schema = require('json!schema/EmployeeChangeHistorySchema.json');
    var Helper = require("app/common/Helper");
    // var list_priority = require('json!app/constant/TaskPriorities.json');
    // var list_type = require('json!app/constant/TaskTypes.json');
    // var list_status = require('json!app/constant/TaskStatus.json');

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "employee_change_history",
        pathCollectionName: "employee_change_history",
        bindings: "employee_change_history-bind",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            return true;
            let return_value = true;
            var keys = {
                "name": "Tên công việc",
                "project_id": "ID Dự án"
            }
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    if (key === 'started_at') {
                        self.$el.find('#' + key).parent().find('input').addClass('is-invalid');
                    }
                    return_value = false;
                } else {
                    self.$el.find('#' + key).addClass('is-valid');
                    // if ((key !== "quocgia_id") && (key !== "gioi_tinh")) {
                    //     self.model.set(key, self.model.get(key).trim());
                    // }
                }
            };
            if (!return_value) {
                self.getApp().notify("Xin mời điền " + notify_value, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.close();
            }
            // var task_id = viewData?.task_id;
            // var project_id = viewData?.project_id;
            // var author_id = viewData?.author_id;
            var task_employee_change_history_id = viewData?.id;
            // let currentUser = self.getApp().currentUser;
            // let current_user_id = currentUser?.id ?? '';
            // document.cookie = "X-USER-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
            // document.cookie = "X-USER-ID=" + current_user_id;
            if (task_employee_change_history_id) {
                //progresbar quay quay
                this.model.set('id', task_employee_change_history_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                self.applyBindings();
                self.registerEvents();
                // if (!task_id) {
                //     self.$el.html("Task id not found")
                // } else if (!project_id) {
                //     self.$el.html("Project id not found")
                // } else if (!author_id) {
                //     self.$el.html("Author id not found")
                // } else {
                //     self.model.set({
                //         "task_id": task_id,
                //         "project_id": project_id,
                //         "author_id": author_id
                //     });
                //     self.applyBindings();
                //     self.registerEvents();
                // }
            }
        },
        registerEvents: function () {
            var self = this;

            let change_at_el = self.$el.find("#change_at");
            change_at_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(moment().toDate()),
                dateFormat: "dd/mm/yyyy",
                position: "bottom left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // onSelect: function (datetime) {
                //     var timestamp = Helper.stringToTimestampSecond(datetime);
                //     self.model.set("change_at", timestamp);
                // },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("change_at")) {
                change_at_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("change_at")) * 1000))
            }

            self.$el.find(`[data-dialog="task_employee_change_history"][data-id="btn_close"]`).unbind("click").bind("click", function () {
                self.close();
            });

            // self.$el.find('#time_spent').on('change.gonrin', function (e) {
            //     self.format_data('time_spent');
            // });
            // self.$el.find('#time_remaining').on('change.gonrin', function (e) {
            //     self.format_data('time_remaining');
            // });
            // let content_val = self.model.get("content");
            // if (!content_val) {
            //     content_val = '<p>Nội dung công việc</p>';
            // }
            // self.$el.find("#content").html(content_val);
            // DecoupledEditor
            //     .create(document.querySelector('#content'))
            //     .then(editor => {
            //         const toolbarContainer = document.querySelector('#toolbar-container');

            //         toolbarContainer.appendChild(editor.ui.view.toolbar.element);
            //         self.global_editor = editor;
            //     })
            //     .catch(error => {
            //         console.error(error);
            //     });
        },
    });
});