define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/member_dialog.html'),
        schema = require('json!schema/ProjectEmployeeSchema.json');
    var Helper = require("app/common/Helper");

    let project_roles = [
        { "role_id": 1, "role_code": "1", "role_name": "Assistant Manager" },
        { "role_id": 2, "role_code": "2", "role_name": "Manager" },
        { "role_id": 3, "role_code": "3", "role_name": "Team Member" },
        { "role_id": 4, "role_code": "4", "role_name": "Accountant" }
    ];

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "projects_employees",
        pathCollectionName: "projects_employees",
        bindings: "member-bind",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "employee_id": "Member",
                "project_id": "Project"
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
            let project_member_id = viewData?.id;
            // let project_id = viewData?.project_id;
            let project_id = self.getApp().getRouter().getParam("project_id");
            if (project_member_id) {
                //progresbar quay quay
                this.model.set('id', project_member_id);
                this.model.fetch({
                    success: function (data) {
                        self.applyBindings();
                        self.registerEvents();
                    },
                    error: function () {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                self.$el.find('#btn_delete').hide();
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

            self.$el.find(`[data-dialog="project_member"][data-id="btn_apply"]`).unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find(`[data-dialog="project_member"][data-id="btn_close"]`).unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find(`[data-dialog="project_member"][data-id="btn_delete"]`).unbind("click").bind("click", function () {  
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
                                self.trigger("project_member");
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
            self.selectize_member();
            self.selectize_project_role();
            let project_info = '';
            if (!!self.model.get("project")) {
                project_info = (self.model.get("project")?.name ?? '') +
                    (self.model.get("project")?.code ? "(" + self.model.get("project").code + ")" : '')
                self.$el.find('#project_name').html(project_info);
            } else {
                self.get_project_info();
            }
            self.switchUI();
        },
        switchUI: function () {
            var self = this;

            self.$el.find(".switch input[id='is_accounting_approval']").unbind("click").bind("click", function ($event) {
                if (self.$el.find(this).is(":checked")) {
                    self.model.set("is_accounting_approval", true);
                } else {
                    self.model.set("is_accounting_approval", false);
                }
            });
            if (!!self.model.get("is_accounting_approval")) {
                self.$el.find(".switch input[id='is_accounting_approval']").prop("checked", true);
            }

            self.$el.find(".switch input[id='status']").unbind("click").bind("click", function ($event) {
                if (self.$el.find(this).is(":checked")) {
                    self.model.set("status", 1);
                } else {
                    self.model.set("status", 0);
                }
            });
            if (!!self.model.get("status")) {
                self.$el.find(".switch input[id='status']").prop("checked", true);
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
                    // self.trigger("project_member", response);
                    self.trigger("project_member");
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        selectize_project_role: function () {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#role_id").selectize({
                maxItems: 1,
                valueField: "role_id",
                labelField: "role_name",
                searchField: ["role_id", "role_code", "role_name"],
                preload: true,
                placeholder: 'Choose role....',
                selectOnTab: true,
                options: project_roles,

                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.role_name ? '<span class="name">' + escape(item.role_name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.role_name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.role_name + '</div>' : '');
                        return '<div>' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let obj = self.$el.find("#role_id")[0].selectize.options[value];
                    self.model.set({
                        "role_id": value,
                        "role_code": obj.role_code,
                        "role_name": obj.role_name
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "role_id": null,
                        "role_code": null,
                        "role_name": null
                    });
                }
            });
        },
        load_member: function (query = '', callback) {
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
            var url = (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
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
        selectize_member: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#employee_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose member....',
                selectOnTab: true,
                load: function (query, callback) {
                    let employee_id = self.model.get('employee_id'); // chua optimize
                    if (count == 0 && !!self.model.get('employee')) {
                        self.$el.find('#employee_id')[0].selectize.addOption({
                            id: employee_id,
                            employee_no: self.model.get('employee')?.employee_no,
                            name: self.model.get('employee')?.name,
                            name_for_search: self.model.get('employee')?.name_for_search,
                            email: self.model.get('employee')?.email
                        })
                        self.$el.find('#employee_id')[0].selectize.setValue(employee_id);
                        count += 1;
                    }
                    self.load_member(query, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
                        return '<div>' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let obj = self.$el.find("#employee_id")[0].selectize.options[value];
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
        get_project_info: function (params) {

        }
    });
});