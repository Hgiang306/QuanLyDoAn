define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/summary.html'),
        schema = require('json!schema/ProjectSchema.json');
    var MenuView = require('app/project/MenuView');
    // var StepDialogView = require('app/project_process/project_process_step/ModelDialogView');    
    var TaskDialogView = require('app/task/ModelDialogView');

    // var MembersView = require('./MembersView');
    var list_status = require('json!app/constant/TaskStatus.json');
    var background_colors = ["#8777d992", '#8777d9', '#ffcc00', '#51cc8a', '#f15281'];
    var line_height = ['25px', '30px', '27px', '25px', '22px', '20px'];
    // var line_height = { "1": '20px', "2": '22px', "3": '25px', "4": '27px', "5": '30px' };
    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "project",
        // pathCollectionName: "project_process_step",        
        pathCollectionName: "task",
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
            self.filterObj["status"] = [];
            self.filterObj["component_id"] = [];
            self.filterObj["assignee_id"] = [];

            var project_id = this.getApp().getRouter().getParam("project_id");
            if (project_id) {
                // self.getApp().showloading();
                $.ajax({
                    // url: self.serviceURL + '/user/current_user',
                    url: self.getApp().serviceURL + '/api/v1/project_summary?project_id=' + project_id,
                    dataType: "json",
                    success: function (data) {
                        console.log("data------------", data);

                        self.model.set(data);
                        self.applyBindings();
                        self.registerEvents();
                        self.registerMenu();
                        self.fetchPlanData();
                        // self.renderMemberView();
                        // self.getApp().hideloading();
                    },
                    error: function (XMLHttpRequest, textStatus, errorThrown) {
                        // self.getApp().hideloading();
                    }
                });
            } else {
                self.getApp().router.navigate("project/collection");
            }

        },
        registerEvents: function () {
            var self = this;
            self.init_gantt_chart();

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

            self.selectize_status();
            self.selectize_component();
            self.selectize_assignee();

            self.$el.find('#btn_clear_filter').click(function () {
                self.$el.find("#grid_search").val('');
                // self.$el.find('#scheduled_date').data("gonrin").setValue(moment().startOf('day').unix());
                // self.$el.find('#status').data("gonrin").setValue(null);
                self.$el.find("#status")[0].selectize.clear();
                self.$el.find("#assignee_id")[0].selectize.clear();
                self.$el.find("#component_id")[0].selectize.clear();
                self.gantt_data = [];
                self.filterObj = {};
                self.filterObj["status"] = [];
                self.filterObj["component_id"] = [];
                self.filterObj["assignee_id"] = [];
                self.$el.find("#grid_search input").focus().select();
                self.fetchPlanData();
            });
        },        
        selectize_status: function () {
            var self = this;
            let ds_status = list_status.slice();
            ds_status.unshift({ value: null, text: "All" });
            var count = 0;
            var $select = self.$el.find("#status").selectize({
                maxItems: 20,
                plugins: ["remove_button"],
                valueField: "value",
                labelField: "text",
                searchField: ["text"],
                preload: true,
                placeholder: 'Choose Status ..',
                selectOnTab: true,
                delimiter: ",",
                persist: false,
                options: ds_status,
                onItemAdd: function (value, $item) {
                    self.filterObj["status"].push(value);
                    self.fetchPlanData();
                },
                onItemRemove: function (value) {
                    for (var i = 0; i < self.filterObj["status"].length; i++) {
                        if (self.filterObj["status"][i] === value) {
                            self.filterObj["status"].splice(i, 1);
                            i--;
                        }
                    }
                    self.fetchPlanData();
                },
            });
        },
        load_component: function (query = '', callback) {
            var self = this;

            let project_id = self.getApp().getRouter().getParam("project_id");
            if (!project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            if (!!project_id) {
                arr_filters.push({ 'project_id': { '$eq': project_id } });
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
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + "component" +
                "?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_component: function (category) {
            var self = this;
            var $select = self.$el.find(`#component_id`).selectize({
                maxItems: 20,
                plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search"],
                preload: true,
                placeholder: 'Choose component ...',
                selectOnTab: true,
                delimiter: ",",
                persist: false,

                load: function (query, callback) {
                    self.load_component(query, callback);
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
                    self.filterObj["component_id"].push(value);
                    self.fetchPlanData();
                },
                onItemRemove: function (value) {
                    for (var i = 0; i < self.filterObj["component_id"].length; i++) {
                        if (self.filterObj["component_id"][i] === value) {
                            self.filterObj["component_id"].splice(i, 1);
                            i--;
                        }
                    }
                    console.log("component_id_onItemRemove=====================", self.filterObj["component_id"], value);
                    self.fetchPlanData();
                }
            });
        },
        load_employee: function (query = '', callback) {
            var self = this;

            let project_id = self.getApp().getRouter().getParam("project_id");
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
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=15" +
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
        selectize_assignee: function (input_id) {
            var self = this;
            var $select = self.$el.find("#assignee_id").selectize({
                maxItems: 20,
                plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: 'Choose assignee..',
                selectOnTab: true,
                delimiter: ",",
                persist: false,

                load: function (query, callback) {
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
                    self.filterObj["assignee_id"].push(value);
                    self.fetchPlanData();
                },
                onItemRemove: function (value) {
                    for (var i = 0; i < self.filterObj["assignee_id"].length; i++) {
                        if (self.filterObj["assignee_id"][i] === value) {
                            self.filterObj["assignee_id"].splice(i, 1);
                            i--;
                        }
                    }
                    self.fetchPlanData();
                }
            });
        },
        registerMenu: function () {
            var self = this;
            var menuView = new MenuView();
            menuView.model.set("id", this.getApp().getRouter().getParam("project_id"));
            menuView.render();
            self.$el.find("#menu-container").empty();
            self.$el.find("#menu-container").append(menuView.$el);
            self.getApp().addActiveMenu("#summary")

        },
        fetchPlanData: function () {
            var project_id = this.getApp().getRouter().getParam("project_id");
            var self = this;
            if (!project_id) {
                return false;
            }
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'project_id': { '$eq': project_id } }
            ];
            // if (!!self.filterObj['status']) {
            //     arr_filters.push({
            //         "status": { "$eq": self.filterObj['status'] }
            //     });
            // }
            if (!!self.filterObj['status'] && self.filterObj['status'].length > 0) {
                arr_filters.push({
                    "status": { "$in": self.filterObj['status'] }
                });
            }
            if (!!self.filterObj['assignee_id'] && self.filterObj['assignee_id'].length > 0) {
                arr_filters.push({
                    "assignee_id": { "$in": self.filterObj['assignee_id'] }
                });
            }
            if (!!self.filterObj['component_id'] && self.filterObj['component_id'].length > 0) {
                arr_filters.push({
                    "component_id": { "$in": self.filterObj['component_id'] }
                });
            }
            let text_search = self.$el.find("#grid_search input").val().trim();
            if (!!text_search) {
                arr_filters.push(
                    { "name_for_search": { "$likeI": self.getApp().convert_khongdau(text_search) } }
                );
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "sprint_id", "direction": "asc" }, { "field": "ordinal", "direction": "asc" },
                { "field": "sub_ordinal", "direction": "asc" }, { "field": "start_time", "direction": "asc" }]
            };
            let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
                "?results_per_page=1000" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "") + "&project_id=" + project_id;
            $.ajax({
                // url: self.serviceURL + '/user/current_user',
                url: path,
                dataType: "json",
                success: function (data) {
                    // self.$el.find("#nums_per_page").html(data.num_results);
                    // self.renderPlanView(data.objects);
                    self.renderGanttChartView(data.objects);
                },
                error: function (XMLHttpRequest, xhr, errorThrown) {
                    self.getApp().notify(XMLHttpRequest.responseJSON.error_message, { type: "danger" });
                }
            });
        },
        renderGanttChartView: function (objects) {
            var self = this;
            var project_tasks = objects;

            if ((!project_tasks) || (project_tasks.length == 0)) {
                self.gantt_data = [];
                self.ganttChart.refreshData();
                self.handleClickLines();
            }
            if ((!!project_tasks) && (project_tasks.length > 0)) {
                self.gantt_data = [];
                let task_quantity = {};
                let task_recordID = {};
                let task_recordID_count = 1;
                let sub_task_ord = {};

                for (var i = 0; i < project_tasks.length; i++) {
                    if (!project_tasks[i]?.start_time) {
                        continue;
                    }
                    let task_key = "temp_key";
                    if (!!project_tasks[i]?.parent_project_process_step_id) {
                        task_key = project_tasks[i].parent_project_process_step_id;
                    } else {
                        task_key = project_tasks[i].id;
                    }

                    if (!!task_quantity[task_key]) {
                        task_quantity[task_key] = task_quantity[task_key] + 1;
                    } else {
                        task_quantity[task_key] = 1;
                    }
                }

                for (const key in task_quantity) {
                    if (Object.hasOwnProperty.call(task_quantity, key)) {
                        task_recordID[key] = task_recordID_count;
                        task_recordID_count = task_recordID_count + task_quantity[key];
                    }
                }

                for (var i = 0; i < project_tasks.length; i++) {
                    if (!project_tasks[i]?.start_time) {
                        continue;
                    }

                    if (!!project_tasks[i].parent_project_process_step_id) {
                        console.log("renderGanttChartView=====================");

                        if (!sub_task_ord[project_tasks[i].parent_project_process_step_id]) {
                            sub_task_ord[project_tasks[i].parent_project_process_step_id] = 0;
                        }
                        sub_task_ord[project_tasks[i].parent_project_process_step_id] =
                            sub_task_ord[project_tasks[i].parent_project_process_step_id] + 1;
                    }

                    let row_data = {};

                    let temp_record_id = i + 101;
                    let sub_task_ord_def = "00" + i;
                    let row_name = project_tasks[i].name;
                    if (!!project_tasks[i]?.is_sub_task) {
                        row_name = '- ' + row_name;
                    }

                    if (!project_tasks[i].parent_project_process_step_id) {
                        temp_record_id = task_recordID[project_tasks[i].id];

                        console.log("renderGanttChartView=====================1");
                    } else {

                        console.log("renderGanttChartView=====================2");
                        if (!!task_recordID[project_tasks[i].parent_project_process_step_id]) {
                            temp_record_id = task_recordID[project_tasks[i].parent_project_process_step_id] +
                                (sub_task_ord[project_tasks[i].parent_project_process_step_id] || 1);
                        }
                        row_name = `<div class="displayflex"><div style="width: 10% !important; border-right: solid 0.5px #AAAAAA; text-align: center; font-weight: normal;">${sub_task_ord[project_tasks[i].parent_project_process_step_id] ?? sub_task_ord_def}</div><div style="padding-left: 6px; width: 90% !important; font-weight: normal;">${row_name}</div></div>`;
                    }

                    var start_time = project_tasks[i].start_time * 1000;
                    var end_time = start_time + 1;
                    if (!!project_tasks[i]?.end_time) {
                        end_time = project_tasks[i].end_time * 1000;
                    }

                    var status = '';
                    list_status.forEach(element => {
                        if (project_tasks[i].status == element.value) {
                            status = element.text;
                        }
                    });

                    let row_color = '';
                    if (project_tasks[i].status == 1) {
                        row_color = background_colors[0];
                    } else if ([2, 3, 4].includes(project_tasks[i].status)) {
                        row_color = background_colors[1];
                    } else if (project_tasks[i].status == 5) {
                        row_color = background_colors[2];
                    } else if (project_tasks[i].status == 6) {
                        row_color = background_colors[3];
                    }
                    if (project_tasks[i].end_time < Date.now() / 1000 && project_tasks[i].status != 5
                        && project_tasks[i].status != 6) {
                        row_color = background_colors[4];
                    }

                    row_data["recordID"] = temp_record_id;
                    row_data["row"] = row_name;

                    row_data["uuid"] = project_tasks[i].id;
                    row_data["dataBundle"] = {
                        "uuid": project_tasks[i].id,
                        "parent_id": project_tasks[i].parent_task_id ?? "",
                        "project_id": project_tasks[i].project_id ?? ""
                    };
                    row_data["bgcolor"] = row_color;

                    let assignee_name = !!project_tasks[i]?.assignee_name ? project_tasks[i].assignee_name : '';
                    row_data["tooltip"] = `<div class="bootstrap-css">
                        <div class="d-flex align-items-center justify-content-between">
                        <div class="">${assignee_name}</div>
                        <div class="text-info ms-3">${status ?? ''}</div></div>
                        <div class="">${moment.unix(project_tasks[i]?.start_time ?? '').format("DD/MM/YYYY hh:mm")} - ${moment.unix(project_tasks[i]?.end_time ?? '').format("DD/MM/YYYY hh:mm")}</div>       
                    </div>`;
                    row_data["start"] = start_time;
                    row_data["end"] = end_time;
                    row_data["height"] = line_height[project_tasks[i]?.priority || 0];

                    self.gantt_data.push(row_data);
                }
                self.ganttChart.refreshData();
                self.handleClickLines();
            }
        },
        init_gantt_chart: function () {
            var self = this;
            self.$el.find("#gantt_chart").html("");
            function refreshFunction() {
                return self.gantt_data;
            }
            let params = {
                sidebarHeader: "No use",
                noDataFoundMessage: "Record not found",
                startTimeAlias: "start",
                endTimeAlias: "end",
                idAlias: "recordID",
                rowAlias: "row",
                linkAlias: null,
                tooltipAlias: "tooltip",
                chartType: "month",
                templateColumnWidth: "300px",
                use_monthday_text: true,
                translateLang: {
                    "hour": "hour", "day": "day", "week": "week",
                    "month": "Month", "quarter": "Quarter", "year": "Year"
                },

                refreshFunction: refreshFunction
            }
            // "hour", "day", "week", "month", "quarter","year"

            //Create the chart.
            //On first render the chart will call its refreshData function on its own.
            self.ganttChart = new Gantt("gantt_chart", params);
            self.$el.find(`[data-chart-type]`).unbind("click").bind("click", function () {
                let chartType = this.dataset.chartType;
                self.ganttChart.refreshData({ "chartType": chartType });
                self.handleClickLines();
            });
            // self.ganttChart.refreshData();
        },
        handleClickLines: function () {
            var self = this;
            self.$el.find(`.gonrin-gantt-row-entry[data-uuid]`).unbind("click").bind("click", function () {
                let project_issues_id = this.dataset.uuid;
                let project_id = this.dataset.project_id;
                self.open_task({
                    "id": project_issues_id,
                    "project_id": project_id
                });

                // let taskDialogView = new TaskDialogView({
                //     viewData: { "id": project_issues_id }
                // });
                // taskDialogView.on("saveTask", function (event) {
                //     self.fetchPlanData();
                // });
                // taskDialogView.dialog();
            });
        },
        open_task: function (view_data = null) {
            if (!view_data) {
                return false;
            }
            var self = this;
            let openTaskDialogView = new TaskDialogView({
                viewData: view_data
            });
            openTaskDialogView.on("saveTask", function (event) {
                self.fetchPlanData();
            });
            openTaskDialogView.on("add_sub_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.on("open_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.dialog({ "size": "large" });
        }
    });
});