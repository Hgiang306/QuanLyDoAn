define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/model_dialog.html'),
        schema = require('json!schema/LeaveRequestSchema.json');
    var Helper = require("app/common/Helper");

    var TaskWorkLogView = require('app/task/task_work_log/TaskWorkLogView');
    let taskWorkLogView = null;
    var stored_leave_requests = [];
    let init_leave_details = false;

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        onInit: true,
        collectionName: "leave_request",
        sub_collectionName: "leave_type",
        table_id: "#leave_details",
        tools: [
            {
                name: "defaultgr",
                type: "group",
                groupClass: "toolbar-group",
                buttons: [
                    {
                        name: "close",
                        type: "button",
                        buttonClass: "btn btn-default btn-sm waves-effect waves-light",
                        label: '<i class="fas fa-chevron-left mr-1"></i> ' + gonrinApp().translate("Close"),
                        command: function () {
                            var self = this;
                            self.close();
                        },
                    },
                    {
                        name: "save",
                        type: "button",
                        buttonClass: "btn btn-success btn-sm waves-effect waves-light",
                        label: '<i class="far fa-save mr-1"></i> ' + gonrinApp().translate("Save"),
                        command: function () {
                            var self = this;
                            self.saveModel();
                        },
                        visible: function () {
                            return true;
                        },
                    },
                    {
                        name: "delete",
                        type: "button",
                        buttonClass: "btn btn-danger btn-sm waves-effect waves-light",
                        label: '<i class="fas fa-times mr-1"></i> ' + gonrinApp().translate("Delete"),
                        command: function () {
                            var self = this;
                            self.model.destroy({
                                success: function (model, response) {
                                    self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                                    // self.getApp().getRouter().navigate(self.collectionName + "/collection");
                                    self.getApp().router.refresh();
                                    self.close();
                                },
                                error: function (model, xhr, options) {
                                    self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                                }
                            });
                            return;
                        },
                        visible: function () {
                            // return false;
                            // return !!this.getApp().getRouter().getParam('id');
                            return !!this.viewData?.id;
                        },
                    },
                ],
            },
        ],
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
                    if (key === 'start_time') {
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
            if (!viewData) { self.close(); }
            var model_id = viewData?.id;
            // let currentUser = self.getApp().currentUser;
            // let current_user_id = currentUser?.id ?? '';
            // document.cookie = "X-USER-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
            // document.cookie = "X-USER-ID=" + current_user_id;
            if (model_id) {
                this.model.set("id", model_id);
                this.getApp().showloading();
                this.model.fetch({
                    success: function (data) {
                        self.getApp().hideloading();
                        self.applyBindings();
                        self.loadOnInit();
                    },
                    error: function () {
                        self.getApp().hideloading();
                        self.getApp().notify({ message: "Lỗi hệ thống, vui lòng thử lại sau." }, { type: "danger" });
                    },
                });
            } else {
                self.applyBindings();
                self.loadOnInit();
                self.set_default();
            }
        },
        saveModel: function () {
            var self = this;

            if (!self.validateData()) { return false; }
            self.model.set("leave_details", stored_leave_requests);
            // if (start_time > end_time) {
            //     self.getApp().notify("Thời gian bắt đầu phải trước thời gian kết thúc! ", { type: 'warning' });
            //     return false
            // }
            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    self.trigger("save_model", response);
                    self.getApp().router.refresh();
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        loadOnInit: function () {
            var self = this;
            const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            self.$el.find("#from_time").datepicker({
                classes: "", language: "vi", startDate: new Date(),
                dateFormat: "dd/mm/yyyy", position: "top left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    let the_date = moment(datetime, "DD/MM/YYYY HH:mm");
                    console.log("datetime======", datetime, the_date);
                    self.model.set({
                        "from_time": timestamp,
                        "from_day": weekday[the_date.day()],
                        "from_date": the_date.format("DD-MMM-YYYY")
                    });
                    self.change_leave_items();
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });

            if (!!self.model.get("from_time")) {
                self.$el.find("#from_time").datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("from_time")) * 1000))
            }

            self.$el.find("#to_time").datepicker({
                classes: "", language: "vi",
                startDate: new Date(moment().toDate()),
                dateFormat: "dd/mm/yyyy", position: "top left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    let the_date = moment(datetime, "DD/MM/YYYY HH:mm");
                    self.model.set({
                        "to_time": timestamp,
                        "to_day": weekday[the_date.day()],
                        "to_date": the_date.format("DD-MMM-YYYY")
                    });
                    self.change_leave_items();
                },
                onShow: function (event) { },
                onHide: function (event) { },

            });
            if (!!self.model.get("to_time")) {
                self.$el.find("#to_time").datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("to_time")) * 1000))
            }
            self.selectize_leave_type();
            self.selectize_employee();
            // self.registerMenu();
            self.render_leave_items();

            self.$el.find('#add_leave_type').unbind("click").bind("click", function () {
                self.close();
                // let path = self.sub_collectionName + '/model';
                let path = self.sub_collectionName + '/collection';
                self.getApp().getRouter().navigate(path);
            });
            self.getApp().multi_language(self.$el);
        },
        set_default: function () {
            const self = this;
            const day_now = new Date();
            day_now.setHours(0, 0, 0, 0);
            self.$el.find("#from_time").datepicker().data("datepicker").selectDate(day_now);
            day_now.setHours(23, 59, 59, 999);
            self.$el.find("#to_time").datepicker().data("datepicker").selectDate(day_now);
        },
        change_leave_items: function () {
            var self = this;
            if (!init_leave_details) {
                return false;
            }
            if (!self.model.get("from_time") || !self.model.get("to_time")) {
                return false;
            }
            this.$el.find(this.table_id).find('table tbody').html('');
            let start_date = new Date(parseInt(self.model.get("from_time")) * 1000);
            let end_date = new Date(parseInt(self.model.get("to_time")) * 1000);
            start_date.setHours(0, 0, 0, 0); end_date.setHours(0, 0, 0, 0);
            stored_leave_requests = [];
            for (let i = start_date.getTime(); i <= end_date.getTime(); i += (24 * 60 * 60 * 1000)) {
                let obj = {};
                obj["time"] = i;
                obj["date"] = moment.unix(i / 1000).format("DD/MM/YYYY");
                obj["leavecount"] = 1;
                obj["display"] = new Date(i);
                obj["ishalfday"] = false;
                stored_leave_requests.push(obj);
                // if (stored_leave_requests.length == 0) {
                //     stored_leave_requests.push(obj);
                // } else if (i > stored_leave_requests[stored_leave_requests.length - 1]["time"]) {
                //     stored_leave_requests.push(obj);
                // } else if (i < stored_leave_requests[0]["time"]) {
                //     stored_leave_requests.unshift(obj);
                // }
            }
            let ord = 0;
            for (let i = 0; i < stored_leave_requests.length; i++) {
                self.appendHtml(ord, stored_leave_requests[i]);
                ord += 1;
            }
            // for (let i = 0; i < stored_leave_requests.length; i++) {
            //     if (start_date > stored_leave_requests[i]["time"]) {
            //         stored_leave_requests.splice(i, 1);
            //     }
            //     else if (end_date < stored_leave_requests[i]["time"]) {
            //         stored_leave_requests.splice(i, 1);
            //     } else {
            //         self.appendHtml(ord, stored_leave_requests[i]);
            //         ord += 1;
            //     }
            // }
        },
        render_leave_items: function () {
            var self = this;
            this.$el.find(this.table_id).find('table tbody').html('');
            stored_leave_requests = self.model.get("leave_details") || [];
            let ord = 0;
            for (let i = 0; i < stored_leave_requests.length; i++) {
                self.appendHtml(ord, stored_leave_requests[i]);
                ord += 1;
            }
            init_leave_details = true;
        },
        appendHtml: function (index = null, or_item = {}) {
            var self = this;
            let or_item_html = `<tr class="align-middle" data-inventory_id="${or_item?.inventory_id ?? ''}">
                <td class="text-center" colspan="1">${index + 1}</td>
                <td colspan="1">
                    <div class="text-end">              
                        ${or_item?.date ?? ''}
                    </div>
                </td>
                <td class="text-end" colspan="1"  style="width: 40%;">
                	<input type="text" class="form-control" data-key="status"/>
                </td>
            </tr>`;
            let trow_ = $(or_item_html).data("row_data", or_item);
            let ds_status = [{ value: true, text: "HalfDay" }, { value: false, text: "FullDay" }];
            trow_.find(`[data-key="status"]`).combobox({
                textField: "text",
                valueField: "value",
                placeholder: "--Choose--",
                dataSource: ds_status,
                value: (or_item?.ishalfday ?? false)
            });
            trow_.find(`[data-key="status"]`).on('change.gonrin', function (event) {
                stored_leave_requests[index]['ishalfday'] = event.value;
            });
            this.$el.find(this.table_id).find('table tbody').append(trow_);
        },
        load_leave_type: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': query } },
                        { 'code': { '$likeI': query } }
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
            // if (!!self.viewData?.project_id) {
            //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
            // }
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + self.sub_collectionName
                + "?results_per_page=10" + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_leave_type: function (input_id) {
            var self = this;
            var initial_selectize_leave_type = false;
            let selectize_placeholder = self.getApp().translate("Choose") + " " +
                self.getApp().translate("Leave_Type").toLowerCase() + ' ...';
            var $select = self.$el.find("#leave_type_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: selectize_placeholder,
                selectOnTab: true,

                load: function (query, callback) {
                    let leave_type_id = self.model.get('leave_type_id'); // chua optimize
                    if (!initial_selectize_leave_type && !!self.model.get('leave_type_name')) {
                        self.$el.find('#leave_type_id')[0].selectize.addOption({
                            id: leave_type_id,
                            name: self.model.get('leave_type_name'),
                        })
                        self.$el.find('#leave_type_id')[0].selectize.setValue(leave_type_id);
                    }
                    self.load_leave_type(query, callback);
                    initial_selectize_leave_type = true;
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="item_selectize px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="option_item_selectize px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    if (!initial_selectize_leave_type) { return false; }
                    let slt_obj = self.$el.find("#leave_type_id")[0].selectize.options[value];
                    self.model.set({
                        "leave_type_id": value,
                        "leave_type_name": slt_obj.name
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "leave_type_id": null,
                        "leave_type_name": null
                    });
                }
            });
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
                        { 'code': { '$likeI': query } }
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
            // if (!!self.viewData?.project_id) {
            //   extra_params = extra_params + "&project_id=" + self.viewData.project_id;
            // }
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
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
        selectize_employee: function (input_id) {
            var self = this;
            var initial_selectize_employee = false;
            let selectize_placeholder = self.getApp().translate("Choose") + " " +
                self.getApp().translate("Employee").toLowerCase() + ' ...';
            var $select = self.$el.find("#employee_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: selectize_placeholder,
                selectOnTab: true,

                load: function (query, callback) {
                    let employee_id = self.model.get('employee_id'); // chua optimize
                    if (!initial_selectize_employee && !!self.model.get('employee_id')) {
                        self.$el.find('#employee_id')[0].selectize.addOption({
                            id: employee_id,
                            name: self.model.get('employee')?.name,
                            name_for_search: self.model.get('employee')?.name_for_search,
                            code: self.model.get('employee')?.code
                        })
                        self.$el.find('#employee_id')[0].selectize.setValue(employee_id);
                    }
                    self.load_employee(query, callback);
                    initial_selectize_employee = true;
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="item_selectize px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${item.name}</span>` : '');
                        return '<div class="option_item_selectize px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    if (!initial_selectize_employee) { return false; }
                    let slt_obj = self.$el.find("#employee_id")[0].selectize.options[value];
                    self.model.set({
                        "employee_id": value
                    });

                },
                onItemRemove: function (value) {
                    self.model.set({
                        "employee_id": null
                    });
                }
            });
        },
        renderTaskWorkLog: function (task_id = null) {
            if (!task_id) {
                return false;
            }
            taskWorkLogView = new TaskWorkLogView({
                el: $('#task_work_logs'),
                viewData: { "task_id": task_id }
            });
            taskWorkLogView.on("task_work_log", function (event) {
                taskWorkLogView.renew_task_work_log();
            });
            taskWorkLogView.render();
        },
    });
});