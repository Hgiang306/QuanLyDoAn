define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/sprint_dialog.html'),
        schema = require('json!schema/SprintSchema.json');
    var Helper = require("app/common/Helper");

    let sprint_types = [{ "value": "1_week", "text": "1 week" }, { "value": "2_week", "text": "2 weeks" }
        , { "value": "3_week", "text": "3 weeks" }, { "value": "4_week", "text": "4 weeks" }, { "value": "custom", "text": "Custom" }];
    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "sprint",
        pathCollectionName: "sprint",
        bindings: "sprint-bind",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "name": "Name",
                "start_time": "Start time"
            }
            let selectize_ids = ["employee_id"];
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    if (key in selectize_ids) {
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
                notify_value = "Please fill in " + notify_value;
                notify_value = notify_value.slice(0, -2);
                self.getApp().notify({ message: notify_value }, { type: "danger" });
                // self.getApp().notify("Xin mời điền " + notify_value, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.close();
            }
            let project_sprint_id = viewData?.id;
            // let project_id = viewData?.project_id;
            let project_id = self.getApp().getRouter().getParam("project_id");
            if (project_sprint_id) {
                //progresbar quay quay
                this.model.set('id', project_sprint_id);
                this.model.fetch({
                    success: function (data) {
                        self.applyBindings();
                        self.registerEvents();
                        if (!!self.viewData?.dialog_type && self.viewData.dialog_type == "start_sprint") {
                            self.$el.find(`[data-id="btn_start"]`).show();
                            self.$el.find(`[data-id="btn_apply"]`).hide();
                            self.$el.find(`[data-id="btn_delete"]`).hide();
                        } else {
                            self.$el.find(`[data-id="btn_start"]`).hide();
                        }
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                self.$el.find(`[data-dialog="project_sprint"][data-id="btn_delete"]`).hide();
                self.$el.find(`[data-dialog="project_sprint"][data-id="btn_start"]`).hide();
                if (!project_id) {
                    self.$el.html("Project id not found")
                } {
                    self.model.set({
                        "project_id": project_id,
                    });
                    self.applyBindings();
                    self.registerEvents();
                }
            }
        },
        registerEvents: function () {
            var self = this;

            let start_time_el = self.$el.find("#start_time");
            start_time_el.datepicker({
                classes: "", language: "vi", autoClose: true,
                startDate: new Date(moment().toDate()),
                dateFormat: "dd/mm/yyyy", position: "bottom left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("start_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("start_time")) {
                start_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("start_time")) * 1000))
            } else { start_time_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(0, 0, 0, 0))) }

            let end_time_el = self.$el.find("#end_time");
            end_time_el.datepicker({
                classes: "", language: "vi", autoClose: true,
                startDate: new Date(moment().toDate()),
                dateFormat: "dd/mm/yyyy", position: "bottom left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("end_time", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("end_time")) {
                end_time_el.datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("end_time")) * 1000))
            } else { end_time_el.datepicker().data("datepicker").selectDate(new Date(new Date().setHours(23, 59, 59, 0))) }

            self.$el.find('#type').combobox({
                textField: "text",
                valueField: "value",
                dataSource: sprint_types
            });

            if (!self.model.get("type")) { self.model.set("type", "custom") }
            self.$el.find('#type').data("gonrin").setValue(self.model.get("type"));
            disable_end_time();

            self.$el.find('#type').on('change.gonrin', function (event) {
                if (event.value == "custom") {
                    self.model.set("duration", null);
                } else if (event.value == "1_week") {
                    self.model.set("duration", (7 * 24 * 60 * 60));
                } else if (event.value == "2_week") {
                    self.model.set("duration", (2 * 7 * 24 * 60 * 60));
                } else if (event.value == "3_week") {
                    self.model.set("duration", (3 * 7 * 24 * 60 * 60));
                } else if (event.value == "4_week") {
                    self.model.set("duration", (4 * 7 * 24 * 60 * 60));
                }

                self.model.set("type", event.value);
                disable_end_time();
                self.$el.find(`[data-dialog="project_sprint"][data-id="btn_apply"]`).focus();
            });
            function disable_end_time() {
                self.$el.find(`[data-id="sprint-end-time"]`).show();
                if (self.model.get("type") == "custom") {
                    self.$el.find("#end_time_disable").hide();
                    if (!!self.model.get("end_time")) {
                        end_time_el.datepicker().data("datepicker").selectDate(
                            new Date(parseInt(self.model.get("end_time")) * 1000))
                    }
                } else {
                    self.$el.find("#end_time").hide();
                    self.gen_end_time();
                }
            }

            self.model.on("change:start_time", function () {
                self.handle_end_time();
            });

            self.model.on("change:type", function () {
                self.handle_end_time();
            });


            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_apply"]`).unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_close"]`).unbind("click").bind("click", function () {
                self.close();
            });

            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_start"]`).unbind("click").bind("click", function () {
                self.model.set("status", "processing");
                self.saveModel();
            });

            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_delete"]`).unbind("click").bind("click", function () {
                
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                        <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.model.destroy({
                            success: function (model, response) {
                                self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                                self.getApp().router.refresh();
                                self.close();
                            },
                            error: function (model, xhr, options) {
                                self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                            }
                        });
                    }
                });
               if (window.matchMedia('(max-width: 576px)').matches) {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
            } else {
                $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
            }
            });
            let project_info = '';
            if (!!self.viewData?.project) {
                project_info = (self.viewData?.project?.name ?? '') +
                    (self.viewData?.project?.code ? "(" + self.viewData?.project.code + ")" : '')
                self.$el.find('#project_name').html(project_info);
            }
        },
        saveModel: function () {
            var self = this;
            if (!self.validateData()) {
                return false;
            }
            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    // self.trigger("project_sprint", response);
                    self.trigger("project_sprint");
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        get_project_info: function (params) {

        },
        selectize_: function (params) {
            self.$el.find("#client_type").selectize({
                maxItems: 1,
                valueField: 'value',
                labelField: 'title',
                searchField: 'title',
                options: [
                    { value: "organization", title: 'Organization' },
                    { value: "contact", title: 'Contact' },
                ],
                onItemAdd: function (value, $item) {
                    // let obj =
                    //   self.$el.find("#source_of_hire_id")[0].selectize.options[value];
                    // self.model.set("source_of_hire_id", value);
                    if (value !== self.model.get("client_type")) {
                        self.model.set("client_type", value);
                        self.model.set("client_id", null);
                        self.model.set("client_name", null);
                        self.model.set("client_no", null);
                    }

                },
                onItemRemove: function () {
                    self.model.set("client_type", null);
                    self.model.set("client_id", null);
                    self.model.set("client_name", null);
                    self.model.set("client_no", null);
                    // self.model.set("name", null);
                },
                create: false
            });
            if (!!self.model.get("client_type")) {
                self.$el
                    .find("#client_type")[0]
                    .selectize.setValue(self.model.get("client_type"));
            }
        },
        handle_end_time: function () {
            var self = this;
            console.log("handle_end_time======", self.model.get("duration"), self.model.get("start_time"));
            if (self.model.get("type") == "custom") {
                return false;
            }
            if (!self.model.get("start_time")) {
                return false;
            }
            if (!self.model.get("duration") || !self.model.get("start_time")) {
                return false;
            }
            let end_time = parseInt(self.model.get("start_time")) + parseInt(self.model.get("duration"));
            self.model.set("end_time", end_time);
            self.gen_end_time();
        },
        gen_end_time: function () {
            var self = this;
            let end_time_text = moment.unix(self.model.get("end_time")).format("DD/MM/YYYY HH:mm");
            self.$el.find("#end_time_disable").html(end_time_text);
        }
    });
});