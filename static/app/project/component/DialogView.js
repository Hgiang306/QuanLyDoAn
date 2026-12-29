define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/component_dialog.html'),
        schema = require('json!schema/ComponentSchema.json');
    var Helper = require("app/common/Helper");

    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "component",
        pathCollectionName: "component",
        bindings: "component-bind",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            return true;
            let return_value = true;
            var keys = {
                "lead_id": "Member",
                "project_id": "Project"
            }
            let selectize_ids = ["lead_id"];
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
            let project_component_id = viewData?.id;
            let project_id = viewData?.project_id;
            if (project_component_id) {
                //progresbar quay quay
                this.model.set('id', project_component_id);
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
                self.$el.find(`[data-dialog="project_component"][data-id="btn_delete"]`).hide();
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

            self.$el.find(`[data-dialog="project_component"][data-id="btn_apply"]`).unbind("click").bind("click", function () {
                self.saveModel();
            });
            self.$el.find(`[data-dialog="project_component"][data-id="btn_close"]`).unbind("click").bind("click", function () {
                self.close();
            });
            self.$el.find(`[data-dialog="project_component"][data-id="btn_delete"]`).unbind("click").bind("click", function () {
                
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

            self.selectize_lead_employee();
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
                    // self.trigger("project_component", response);
                    self.trigger("project_component");
                    self.close();
                },
                error: function (model, xhr, options) {
                    self.getApp().notify({ message: 'Save Error!' }, { type: "danger" });
                }
            });
        },
        load_lead_employee: function (query = '', callback) {
            var self = this;
            let project_id = self.viewData.project_id;
            if (!project_id) {
                return false;
            }
            let include_columns = ["id", "employee_no", "name", "name_for_search", "email", "nick_name"];
            var arr_filters = [
                { 'deleted': { '$eq': false } },                
                { 'status': { '$eq': 0 } },
                { 'project_id': { '$eq': project_id } }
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
            var url = (self.getApp().serviceURL || "") + "/api/v1/projects_employees?results_per_page=50" +
                extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    let employee_arr = [];
                    for (let i = 0; i < response.objects.length; i++) {
                        let obj = {};
                        for (let j = 0; j < include_columns.length; j++) {
                            obj[include_columns[j]] = response.objects[i].employee[include_columns[j]];
                        }
                        employee_arr.push(obj);
                    }
                    callback(employee_arr);
                },
                error: function () {
                    callback();
                },
            });
        },
        selectize_lead_employee: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#lead_id").selectize({
                maxItems: 1,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose lead....',
                selectOnTab: true,
                load: function (query, callback) {
                    let lead_id = self.model.get('lead_id'); // chua optimize
                    if (count == 0 && !!lead_id && !!self.model.get('lead_name')) {
                        self.$el.find('#lead_id')[0].selectize.addOption({
                            id: lead_id,
                            name: self.model.get('lead_name')
                        })
                        self.$el.find('#lead_id')[0].selectize.setValue(lead_id);
                        count += 1;
                    }
                    self.load_lead_employee(query, callback);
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
                    let obj = self.$el.find("#lead_id")[0].selectize.options[value];
                    self.model.set({
                        "lead_id": value,
                        "lead_name": obj.name
                    });
                },
                onItemRemove: function (value) {
                    self.model.set({
                        "lead_id": null,
                        "lead_name": null
                    });
                }
            });
        },
    });
});