define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/complete_sprint_dialog.html'),
        schema = require('json!schema/SprintSchema.json');
    var Helper = require("app/common/Helper");
    let data_post = {};
    return Gonrin.ModelDialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "sprint",
        pathCollectionName: "complete_sprint",
        bindings: "sprint-bind",
        tools: [],
        uiControl: {},
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "name": "Name",
                "end_time": "Start time"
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
            data_post = {};
            let project_sprint_id = viewData?.id;
            let sprint_data = viewData?.sprint_data?.model;
            // let count_status = self.viewData?.count_status;
            if (!project_sprint_id) {
                let html_ = `<div class="row">
					<div class="col-md-12">
						<div class="white-box form-horizontal form-material">                        
                            <div class="text-bold text-primary">SPRINT NOT FOUND</div>
                        </div>
					</div>
				</div>`;
                self.$el.html(html_);
            } else {
                data_post["sprint_id"] = project_sprint_id;
                self.model.set(sprint_data);
                self.applyBindings();
                self.registerEvents();
            }
        },
        registerEvents: function () {
            var self = this;

            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_complete"]`).unbind("click").bind("click", function () {
                self.post_data();
            });
            self.$el.find(`[data-dialog="project_sprint"][data-id="btn_close"]`).unbind("click").bind("click", function () {
                self.close();
            });

            let project_info = '';
            if (!!self.viewData?.project) {
                project_info = (self.viewData?.project?.name ?? '') +
                    (self.viewData?.project?.code ? "(" + self.viewData?.project.code + ")" : '')
                self.$el.find('#project_name').html(project_info);
            }

            let count_status = self.viewData?.sprint_data?.count_status;
            console.log("count_status========", count_status);

            if (!!count_status && typeof count_status === 'object') {
                let items_html = '';
                for (const key in count_status) {
                    if (Object.prototype.hasOwnProperty.call(count_status, key)) {
                        items_html += '<div class="form-group ml-3">' + count_status[key] + " " + key + ' issues</div>';
                    }
                }
                let html_count_issues = `<div class="col-md-12">
                    <div class="form-group">This sprint contains:</div>
                    ${items_html}
                </div>`;
                self.$el.find("#count_issues").html(html_count_issues);
            }
            self.selectize_category("sprint");
        },
        post_data: function () {
            var self = this;
            let data = JSON.stringify(data_post);
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + self.pathCollectionName;
            $.ajax({
                url: url,
                type: "POST",
                data: data,
                dataType: "json",
                success: function (response) {
                    self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "successful" });
                    // self.trigger("project_sprint", response);
                    self.trigger("project_sprint");
                    self.close();
                },
                error: function () {
                    self.getApp().notify({ message: self.getApp().translate("save_error") }, { type: "successful" });
                },
            });
        },
        load_category: function (query = '', category, callback) {
            var self = this;
            if (!self.viewData?.project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'status': { '$neq': "completed" } }
            ];
            if (!!self.viewData?.project_id) {
                arr_filters.push({ 'project_id': { '$eq': self.viewData.project_id } });
            }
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
            var url = (self.getApp().serviceURL || "") + "/api/v1/" + category +
                "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    callback(response.objects);
                    // self.controlSelectize();
                },
                error: function () {
                    callback();
                },
            });

        },
        selectize_category: function (category) {
            var self = this;
            var count = 0;
            var $select = self.$el.find(`#${category}_id`).selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose ' + category + " ...",
                selectOnTab: true,

                load: function (query, callback) {
                    self.$el.find(`#${category}_id`)[0].selectize.addOption({
                        id: "back_log",
                        name: "Backlog",
                        name_for_search: "Backlog",
                    })
                    self.$el.find(`#${category}_id`)[0].selectize.setValue("back_log");
                    self.load_category(query, category, callback);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item_selectize">' + (item.name ? '<span class="name_selectize">' +
                            escape(item.name) + '</span>' : '') + '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item.name ? '<div class="option_item_selectize">' + item.name + '</div>' : '');
                        return '<div class="px-2 py-1 border-bottom">' + text + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    data_post["move_to_sprint_id"] = value;
                },
                onItemRemove: function () {
                    delete data_post["move_to_sprint_id"];
                    // self.controlSelectize();
                }
            });
        },
    });
});