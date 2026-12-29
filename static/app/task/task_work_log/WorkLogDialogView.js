define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/work_log_dialog.html'),
        schema = require('json!schema/TaskWorkLogSchema.json');
    var Helper = require("app/common/Helper");
    // var list_priority = require('json!app/constant/TaskPriorities.json');
    // var list_type = require('json!app/constant/TaskTypes.json');
    // var list_status = require('json!app/constant/TaskStatus.json');

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task_work_log",
        pathCollectionName: "task_work_log",
        bindings: "work_log-bind",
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
            var task_id = viewData?.task_id;
            var project_id = viewData?.project_id;
            var author_id = viewData?.author_id;
            var task_work_log_id = viewData?.id;
            // let currentUser = self.getApp().currentUser;
            // let current_user_id = currentUser?.id ?? '';
            // document.cookie = "X-USER-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
            // document.cookie = "X-USER-ID=" + current_user_id;
            if (task_work_log_id) {
                //progresbar quay quay
                this.model.set('id', task_work_log_id);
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
                self.$el.find('#btn_delete').hide();
                if (!task_id) {
                    self.$el.html("Task id not found")
                } else if (!project_id) {
                    self.$el.html("Project id not found")
                } else if (!author_id) {
                    self.$el.html("Author id not found")
                } else {
                    self.model.set({
                        "task_id": task_id,
                        "project_id": project_id,
                        "author_id": author_id
                    });
                    self.applyBindings();
                    self.registerEvents();
                }
            }
        },
        registerEvents: function () {
            var self = this;

            let started_at_el = self.$el.find("#started_at");
            started_at_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(moment().toDate()),
                dateFormat: "dd/mm/yyyy",
                position: "bottom left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("started_at", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("started_at")) {
                started_at_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("started_at")) * 1000))
            }

            self.$el.find(`[data-dialog="task_work_log"][data-id="btn_apply"]`).unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find(`[data-dialog="task_work_log"][data-id="btn_close"]`).unbind("click").bind("click", function () {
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
        saveModel: function () {
            var self = this;
            self.format_data();
            if (!self.validateData()) {
                return false;
            }
            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    // self.trigger("task_work_log", response);
                    self.trigger("task_work_log");
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        format_data: function () {
            let self = this;
            let time_spent = self.$el.find('#time_spent').val();
            let time_remaining = self.$el.find('#time_remaining').val();
            let time_spent_in_seconds = 0, time_remaining_in_seconds = 0;
            if (!!time_spent) {
                let time_spent_obj = self.parse_time_string(time_spent);
                time_spent_in_seconds = time_spent_obj["time_ts"];
                time_spent = time_spent_obj["time"];
            }
            if (!!time_remaining) {
                let time_remaining_obj = self.parse_time_string(time_remaining);
                time_remaining_in_seconds = time_remaining_obj["time_ts"];
                time_remaining = time_remaining_obj["time"];
            }
            self.model.set({
                "time_spent": time_spent,
                "time_spent_in_seconds": time_spent_in_seconds,
                "time_remaining": time_remaining,
                "time_remaining_in_seconds": time_remaining_in_seconds,
            });
            return true;
        },
        parse_time_string: function (time_string = '') {
            // 2w4d6h45m 
            if (!time_string) {
                return { "time": 0, "time_ts": 0 };
            }
            let week = 0, day = 0, hour = 0, minute = 0;
            let the_rest = time_string;
            let index_w = time_string.indexOf('w');
            if (index_w > -1) {
                let week_arr = time_string.split('w');
                week = parseInt(week_arr[0]) || 0;
                the_rest = week_arr[1];
            }
            let index_d = the_rest.indexOf('d');
            if (index_d > -1) {
                let day_arr = the_rest.split('d');
                day = parseInt(day_arr[0]) || 0;
                the_rest = day_arr[1];
            }
            let index_h = the_rest.indexOf('h');
            if (index_h > -1) {
                let hour_arr = the_rest.split('h');
                hour = parseInt(hour_arr[0]) || 0;
                the_rest = hour_arr[1];
            }
            let index_m = the_rest.indexOf('m');
            if (index_m > -1) {
                let minute_arr = the_rest.split('m');
                minute = parseInt(minute_arr[0]) || 0;
                the_rest = minute_arr[1];
            }
            console.log("week_day_hour_minute", week, day, hour, minute);

            if (minute >= 60) {
                hour = hour + Math.floor(minute / 60);
                minute = (minute % 60);
            }
            if (hour >= 24) {
                day = day + Math.floor(hour / 24);
                hour = (hour % 24);
            }
            if (day >= 7) {
                week = week + Math.floor(day / 7);
                day = (day % 7);
            }
            let time = '' + week + "w" + day + "d" + hour + "h" + minute + "m";
            let time_ts = week * (7 * 24 * 60 * 60) + day * (24 * 60 * 60) + hour * (60 * 60) + minute * 60;
            return { "time": time, "time_ts": time_ts };
        }
    });
});