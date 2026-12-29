define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/approve_reject_dialog.html'),
        schema = require('json!schema/ExpenseClaimSchema.json');
    var Helper = require("app/common/Helper");
    var ExpenseClaimItemView = require("./ExpenseClaimItemView");


    let default_ = require('json!app/constant/default_selectize.json');
    let default_currency = default_.currency;
    let stored_data_model = {};

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "expense_claim",        
        api_sub_task: "task",
        // api_sub_task: "task_selectize",
        pathCollectionName: "project_task",
        tools: [],
        uiControl: {
            fields: [
                {
                    field: "items",
                    uicontrol: false,
                    itemView: ExpenseClaimItemView,
                    tools: [
                        {
                            name: "create",
                            type: "button",
                            buttonClass: "btn btn-sm btn-sprint",
                            label: "<span class='fa fa-plus'></span> Add",
                            styleCss: "",
                            command: "create",
                        },
                    ],
                    toolEl: "#expense-claim-item-add",
                }
            ],
        },
        initialize: function () {
            this.getApp().showloading();
        },
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "name": "Expense Claim name",
                "project_id": "Project ID"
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
                self.getApp().notify({ message: "Please fill in " + notify_value }, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            let viewData = self.viewData;
            if (!viewData) {
                self.close();
            }
            stored_data_model = {};
            var expense_claim_id = viewData?.id;
            let currentUser = self.getApp().currentUser;

            if (expense_claim_id) {
                //progresbar quay quay
                this.model.set('id', expense_claim_id);
                this.model.fetch({
                    success: function (data) {
                        self.registerEvents();
                        self.applyBindings();
                        if (self.model.get("status") == 2 || self.model.get("status") == 3) {
                            self.$el.find('[data-id="btn_reject"]').hide();
                            self.$el.find('[data-id="btn_approve"]').hide();
                        }
                        self.render_attachments(self.model.get("attachments"), '#ec_attachments');
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                    complete: function () {
                        self.getApp().hideloading();
                    }
                });
            } else {
                self.$el.find('#btn_delete').hide();
                self.$el.find('#ec_attachments_div').hide();
                // if (!!viewData?.status) {
                //     self.model.set("status", viewData?.status);
                // }
                self.model.set({
                    "creator_user_id": currentUser.id
                })
                if (!!viewData?.project_id) {
                    self.model.set({ "project_id": viewData.project_id });;
                }

                self.applyBindings();
                self.registerEvents();
                // self.selectizeStatusTypePriority();

                self.getApp().hideloading();
            }
        },
        registerEvents: function () {
            var self = this;
            let start_time_el = self.$el.find("#start_time");
            start_time_el.datepicker({
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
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
                classes: "", language: "vi",
                startDate: new Date(), dateFormat: "dd/mm/yyyy",
                position: "top left",
                offset: 12, timepicker: true,
                dateTimeSeparator: " ", timeFormat: "hh:ii",
                // callback events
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

            self.$el.find('[data-id="btn_close"]').unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find('[data-id="btn_reject"]').unbind("click").bind("click", function () {
                self.model.set("status", 2);
                self.saveModel();
            });
            self.$el.find('[data-id="btn_approve"]').unbind("click").bind("click", function () {
                self.model.set("status", 3);
                self.saveModel();
            });
            self.$el.find('[data-id="btn_delete"]').unbind("click").bind("click", function () {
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

            self.$el.find('#exchange_rate').on('change', function (e) {
                console.log("e=================", e, this.value);
                let exchange_rate = parseFloat(this.value);
                let claim_amount = parseFloat(self.$el.find('#claim_amount').val());
                if (!!claim_amount && !!exchange_rate) {
                    let amount = claim_amount * exchange_rate;
                    self.$el.find('#amount').val(amount).change();
                } else {
                    self.$el.find('#amount').val(null).change();
                }
            });

            self.$el.find('#claim_amount').on('change', function (e) {
                console.log("e=================", e, this.value);
                let claim_amount = parseFloat(this.value);
                let exchange_rate = parseFloat(self.$el.find('#exchange_rate').val());
                if (!!claim_amount && !!exchange_rate) {
                    let amount = claim_amount * exchange_rate;
                    self.$el.find('#amount').val(amount).change();
                } else {
                    self.$el.find('#amount').val(null).change();
                }
            });

            self.selectize_task();
            self.selectize_creator();
            self.selectize_report_to();
            self.selectize_claim_currency();
            self.selectize_currency();

            let icon_attach_html = `<span class="hover-pointer me-5">Attachment </span>
                <span class="hover-pointer text-primary ms-5" title="Attachment">
                    <img src="${static_url}/images/task/attachment/file_attach.jpg" class="hover-grow1"
                        style="height: 20px; width: 20px; border-radius: 15%;" alt="">
                </span>`;
            self.$el.find('#add_ec_attachments').html(icon_attach_html);
            self.$el.find('#add_ec_attachments').unbind("click").bind("click", function (event) {
                event.preventDefault();
                if (!self.viewData?.id) { return false; }
                // creating input on-the-fly
                let input_attach_file = $(document.createElement("input"));
                input_attach_file.attr("type", "file");
                // add onchange handler if you wish to get the file :)
                input_attach_file.trigger("click"); // opening dialog
                input_attach_file.on('change', function (event) {
                    let selectedFile = event.target.files[0];
                    let size = selectedFile.size;
                    let file_name = selectedFile.name;
                    let expense_claim_id = self.viewData?.id;
                    let type_of_file = file_name.split(".").pop();
                    // Validate file
                    if (size <= 10000000) {
                        // self.model.unset("attachments");
                        self.upload_func(selectedFile, expense_claim_id);
                    } else {
                        self.getApp().notify({ message: "The file is too large, please choose a smaller file" }, { type: "warning" });
                    }
                });
                return false; // avoiding navigation
            });
        },
        saveModel: function () {
            var self = this;
            // var start_time = self.$el.find('#start_time').data('gonrin').getValue();
            // var end_time = self.$el.find('#end_time').data('gonrin').getValue();
            // self.model.set({
            //     "start_time": start_time,
            //     "end_time": end_time
            // });            
            console.log("expense_claim_item_model", self.model.toJSON());

            self.model.set(stored_data_model);

            if (!self.validateData()) {
                return false;
            }

            // if (self.model.get("start_time") > self.model.get("end_time") ) {
            //     self.getApp().notify({ message: "Start time have to less than End time" }, { type: "warning" });
            //     return false
            // }
            console.log("saveModel========================================", self.model.toJSON());
            self.model.save(null, {
                success: function (model, response, options) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    self.trigger("saveTask", response);
                    self.getApp().router.refresh();
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        upload_func: function (selectedFile, expense_claim_id = null) {
            var self = this;
            // $.LoadingOverlay("show");
            let project_id = self?.viewData?.project_id;
            if (!project_id) { return false; }
            if (!expense_claim_id) { return false; }
            var url = self.getApp().serviceURL + self.urlPrefix + "upload/attachment/" +
                self.collectionName + "/" + project_id + "/" + expense_claim_id;
            var form = document.createElement('form');
            form.enctype = "multipart/form-data";
            //FormData object to store all form key/values
            var formData = new FormData(form);
            if (selectedFile) {
                var file_name = selectedFile.name;
                formData.append('file', selectedFile, file_name); //task_attachment
            }
            // formData.append("project_id", project_id);
            // formData.append("expense_claim_id", expense_claim_id);
            var request = new XMLHttpRequest();
            request.onreadystatechange = function () {
                let this_ = this;
                if (request.readyState === XMLHttpRequest.DONE) {
                    let res = JSON.parse(request.responseText);
                    if (!!res) {
                        self.getApp().notify({ message: "Post file " + (res?.name) + " successful" },
                            { type: "success" }, 300);
                        console.log("response_text========================================", res);
                        let attachment_html = self.gen_attachment_html(res);
                        self.$el.find('#ec_attachments').prepend(attachment_html);
                        self.model.unset("attachments");
                        self.register_attachment_events();
                    }
                    else {
                        try {
                            self.getApp().notify({ message: "ERROR:" + (res.error_message ?? '') }, { type: "danger" }, 300);
                        } catch (err) {
                            self.getApp().notify({ message: "UNKNOWN ERROR" }, { type: "danger" }, 300);
                        }
                    }
                }
            };
            request.open("POST", url);
            let token = getCookie("X-USER-ID");
            request.setRequestHeader("X-USER-ID", token);
            let key = 'X-USER-TOKEN';
            request.send(formData);
            // self.getApp().notify({ message: res.message }, { type: "success" }, 300);
            // self.getApp().router.refresh();
            // $.LoadingOverlay("hide");
        },
        load_task: function (query = '', callback) {
            var self = this;
            let the_project_id = self.getApp().getRouter().getParam("project_id");
            if (!the_project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': query } }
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
            if (!!the_project_id) {
                extra_params = extra_params + "&project_id=" + the_project_id;
            }
            let path_selectize = "task_selectize";
            var ajax_url = (self.getApp().serviceURL || "") + self.urlPrefix + path_selectize +
                "?results_per_page=7" + extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: ajax_url,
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
        selectize_task: function (category) {
            var self = this;
            var count = 0;
            var $select = self.$el.find(`#task_id`).selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose task ...',
                selectOnTab: true,

                load: function (query, callback) {
                    let select_val = self.model.get('task_id');
                    if (count == 0 && !!self.model.get('task_id') && !!self.model.get('task')) {
                        self.$el.find(`#task_id`)[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get(`task`)?.name
                        })
                        self.$el.find(`#task_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    } else if (count == 0 && !!self.viewData?.task_id && !!self.viewData?.task_name) {
                        self.$el.find(`#task_id`)[0].selectize.addOption({
                            id: self.viewData?.task_id,
                            name: self.viewData?.task_name
                        })
                        self.$el.find(`#task_id`)[0].selectize.setValue(self.viewData?.task_id);
                        count += 1;
                    }
                    self.load_task(query, callback);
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
                    // let obj = self.$el.find("#task_id")[0].selectize.options[value];
                    let new_obj = {};
                    new_obj['task_id'] = value;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model['task_id'] = null;
                }
            });
        },
        load_employee: function (query = '', callback) {
            var self = this;

            let project_id = self.getApp().getRouter().getParam("project_id");
            if (!project_id) { project_id = self.model.get("project_id") }
            if (!project_id) { return false; }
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
            if (!!project_id) {
                extra_params = extra_params + "&project_id=" + project_id;
            }
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + "employee?results_per_page=15" +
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
        selectize_creator: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#creator_employee_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose creator employee ...',
                selectOnTab: true, load: function (query, callback) {
                    let select_val = self.model.get('creator_employee_id');
                    if (count == 0 && !!self.model.get('creator_employee_id') && !!self.model.get('creator_name')) {
                        self.$el.find(`#creator_employee_id`)[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get(`creator_name`)
                        })
                        self.$el.find(`#creator_employee_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_employee(query, callback);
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
                    let new_obj = {};
                    let obj = self.$el.find("#creator_employee_id")[0].selectize.options[value];
                    new_obj['creator_employee_id'] = value;
                    new_obj["creator_name"] = obj.name;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model['creator_employee_id'] = null;
                    stored_data_model["creator_name"] = null;
                }
            });
        },
        selectize_report_to: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#report_to_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose report to employee ...',
                selectOnTab: true, load: function (query, callback) {
                    let select_val = self.model.get('report_to_id');
                    if (count == 0 && !!self.model.get('report_to_id') && !!self.model.get('report_to_name')) {
                        self.$el.find(`#report_to_id`)[0].selectize.addOption({
                            id: select_val,
                            name: self.model.get(`report_to_name`)
                        })
                        self.$el.find(`#report_to_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    }
                    self.load_employee(query, callback);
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
                    let new_obj = {};
                    let obj = self.$el.find("#report_to_id")[0].selectize.options[value];
                    new_obj['report_to_id'] = value;
                    new_obj["report_to_name"] = obj.name;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model['report_to_id'] = null;
                    stored_data_model["report_to_name"] = null;
                }
            });
        },

        load_currency: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name': { '$likeI': query } },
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
            var url =
                (self.getApp().serviceURL || "") + self.urlPrefix + "currency?results_per_page=15" +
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
        selectize_claim_currency: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#claim_currency_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "code"],
                preload: true,
                placeholder: 'Choose claim currency ...',
                selectOnTab: true, load: function (query, callback) {
                    let select_val = self.model.get('claim_currency_id');
                    if (count == 0 && !!self.model.get('claim_currency_id') && !!self.model.get('claim_currency_no')) {
                        self.$el.find(`#claim_currency_id`)[0].selectize.addOption({
                            id: select_val,
                            code: self.model.get(`claim_currency_no`)
                        })
                        self.$el.find(`#claim_currency_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    } else if (count == 0 && !!default_currency) {
                        self.$el.find(`#claim_currency_id`)[0].selectize.addOption({
                            id: default_currency["id"],
                            code: default_currency["code"]
                        })
                        self.$el.find(`#claim_currency_id`)[0].selectize.setValue(default_currency["id"]);
                        count += 1;
                    }
                    self.load_currency(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.code ? `<span class="text-md mb-0 text-left">${item.code}</span>` : '');
                        return '<div class="item_selectize px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let text = item.code ? item.code : "";
                        if (!!item.name) {
                            text = text + " (" + item.name + ")"
                        }
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${text}</span>` : '');
                        return '<div class="option_item_selectize px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let new_obj = {};
                    let obj = self.$el.find("#claim_currency_id")[0].selectize.options[value];
                    new_obj['claim_currency_id'] = value;
                    new_obj["claim_currency_no"] = obj.code;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model['claim_currency_id'] = null;
                    stored_data_model["claim_currency_no"] = null;
                }
            });
        },
        selectize_currency: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#currency_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "code"],
                preload: true,
                placeholder: 'Choose currency ...',
                selectOnTab: true, load: function (query, callback) {
                    let select_val = self.model.get('currency_id');
                    if (count == 0 && !!self.model.get('currency_id') && !!self.model.get('currency_no')) {
                        self.$el.find(`#currency_id`)[0].selectize.addOption({
                            id: select_val,
                            code: self.model.get(`currency_no`)
                        })
                        self.$el.find(`#currency_id`)[0].selectize.setValue(select_val);
                        count += 1;
                    } else if (count == 0 && !!default_currency) {
                        self.$el.find(`#currency_id`)[0].selectize.addOption({
                            id: default_currency["id"],
                            code: default_currency["code"]
                        })
                        self.$el.find(`#currency_id`)[0].selectize.setValue(default_currency["id"]);
                        count += 1;
                    }
                    self.load_currency(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        let html = (item.code ? `<span class="text-md mb-0 text-left">${item.code}</span>` : '');
                        return '<div class="item_selectize px-2">' + html + '</div>';
                    },
                    option: function (item, escape) {
                        let text = item.code ? item.code : "";
                        if (!!item.name) {
                            text = text + " (" + item.name + ")"
                        }
                        let html = (item.name ? `<span class="text-md mb-0 text-left">${text}</span>` : '');
                        return '<div class="option_item_selectize px-2">' + html + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let new_obj = {};
                    let obj = self.$el.find("#currency_id")[0].selectize.options[value];
                    new_obj['currency_id'] = value;
                    new_obj["currency_no"] = obj.code;
                    stored_data_model = {
                        ...stored_data_model, ...new_obj
                    };
                },
                onItemRemove: function () {
                    stored_data_model['currency_id'] = null;
                    stored_data_model["currency_no"] = null;
                }
            });
        },
        render_attachments: function (attachments = [], container_attach = null) {
            var self = this;
            if (!container_attach) { return false; }
            if (!attachments) { return false; }
            // attachments = [{ "id": 1 }, { "id": 2 }, { "id": 3 }]
            let list_html = '';
            for (let i = 0; i < attachments.length; i++) {
                list_html += self.gen_attachment_html(attachments[i]);
            }
            self.$el.find(container_attach).html(list_html);

            self.register_attachment_events();

        },
        gen_attachment_html: function (attachment_data = null) {
            if (!attachment_data) {
                return '';
            }
            let attachment_name = '';
            if (!!attachment_data?.name) { attachment_name += attachment_data.name }
            // if (!!attachment_data?.type) { attachment_name += "." + attachment_data.type }
            let attachment_size = 0; let attachment_size_type = 0;
            let size_type = ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB", "BB"];
            if (!!attachment_data?.size) {
                attachment_size = parseInt(attachment_data.size);
                function caculate_size() {
                    if ((attachment_size / 1000) > 0.1) {
                        attachment_size = (attachment_size / 1000).toFixed(2);
                        attachment_size_type += 1;
                    }
                }
                caculate_size();
                attachment_size = '- ' + attachment_size + size_type[attachment_size_type];
            }
            let attachment_html = `<div class="btn-sm btn btn-attachment text-left"
                data-key="attachment-card" data-id="${attachment_data?.id ?? ''}">
                ${attachment_name} ${attachment_size || ''}
                <div type="button" class="close ms-auto" data-key="delete-attachment">×</div></div>`;
            return attachment_html;
        },
        delete_attached_file: function (attachment_task_id = null) {
            var self = this;

            if (!attachment_task_id) {
                return false;
            }
            let task_id = self.viewData.id;
            if (!task_id) { return false; }
            let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                self.collectionName + "/" + task_id + "/" + attachment_task_id;
            $.ajax({
                url: path,
                type: "DELETE",
                headers: {
                    'content-type': 'application/json'
                },
                dataType: 'json',
                beforeSend: function () {
                    self.getApp().showloading();
                },
                complete: function () {
                    self.getApp().hideloading();
                },
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("delete_successfully") }, { type: "danger" });
                    self.$el.find(`[data-key="attachment-card"][data-id="${attachment_task_id}"]`).remove();
                },
                error: function (request, textStatus, errorThrown) {
                    //console.log(request);
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: self.getApp().translate("delete_error") }, { type: "danger" });
                    }
                }
            });
        },
        register_attachment_events: function (attachment_task_id = null) {
            var self = this;
            self.$el.find('[data-key="delete-attachment"]').unbind("click").bind("click", function (event) {
                event.stopPropagation();
                let attachment_task_id = self.$el.find(this).closest('[data-key="attachment-card"]').attr("data-id");
                if (!attachment_task_id) { return false; }
                let message_ = `<div style="text-align:center" class="trash" data-class="trash_dialog">
                    <p style="color: #267fec; font-size:2.5rem;" class="fw-bold">Confirm</p>
                    <div style="text-align: center; font-size: 1.5rem;">
                      <div class="mt-2">Are you sure you want to delete?</div>
                    </div>
                </div>`;
                gonrin.dialog.confirm(message_, function (result) {
                    if (result) {
                        self.delete_attached_file(attachment_task_id)
                    }
                });
                if (window.matchMedia('(max-width: 576px)').matches) {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '100%').css('margin-top', '200px');
                } else {
                    $(`[data-class="trash_dialog"]`).closest('.modal-dialog').css('width', '30%').css('margin-top', '200px');
                }
            });

            self.$el.find('[data-key="attachment-card"]').unbind("click").bind("click", function (event) {
                let attachment_task_id = this.dataset.id;
                if (!attachment_task_id) { return false; }
                let task_id = self.viewData.id;
                if (!task_id) { return false; }
                let path = self.getApp().serviceURL + self.urlPrefix + "attachment/" +
                    self.collectionName + "/" + task_id + "/" + attachment_task_id;
                window.open(path, "_blank");
            });
        }
    });
});