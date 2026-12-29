define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/view.html'),
        schema = require('json!schema/ProjectSchema.json');
    let menu_template = require('text!app/menu/menu_payroll_view.html');

    var Helper = require("app/common/Helper");
    // var MenuView = require('app/project/MenuView');
    // var StepDialogView = require('app/project_process/project_process_step/ModelDialogView');    
    var TaskDialogView = require('app/task/ModelDialogView');

    // var MembersView = require('./MembersView');
    var list_status = require('json!app/constant/TaskStatus.json');
    var background_colors = ['#8777d992', "#2059df", '#ffcc00', '#51cc8a', '#f15281'];
    var line_height = ['25px', '30px', '27px', '25px', '22px', '20px'];
    // var line_height = { "1": '20px', "2": '22px', "3": '25px', "4": '27px', "5": '30px' };
    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        // pathCollectionName: "project_process_step",        
        pathCollectionName: "report/employee/time_sheet",
        gantt_data: [],
        tools: [],
        uiControl: {},
        validateData: function () {
            return true;
        },
        render: function () {
            var self = this;
            self.$el.find("#menu-container").html(menu_template);
            self.gantt_data = [];
            self.filterObj = {};
            // self.applyBindings();
            self.registerEvents();
            self.fetchData();
        },
        registerEvents: function () {
            var self = this;
            self.register_button();

            self.init_gantt_chart();

            self.$el.find("#grid_search input").val("");
            self.$el.find("#grid_search input").attr({ "placeholder": "Search for name" });
            let $textEl = self.$el.find("#grid_search input");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.fetchData();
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
            let ds_status = list_status.slice();
            ds_status.unshift({ value: null, text: "All" });
            self.$el.find('#status').combobox({
                textField: "text",
                valueField: "value",
                placeholder: "Chọn trạng thái",
                dataSource: ds_status,
            });
            self.$el.find('#status').on('change.gonrin', function (event) {
                self.filterObj['status'] = event.value;
                self.fetchData();
                self.$el.find("#grid_search input").focus().select();
            });
            self.selectize_project();

            self.$el.find("#from_time").datepicker({
                classes: "",
                language: "vi",
                startDate: new Date(),
                dateFormat: "dd/mm/yyyy",
                position: "bottom left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    let timestamp = Helper.stringToTimestampSecond(datetime);
                    self.filterObj['from_time'] = timestamp;
                    self.fetchData();
                    self.$el.find("#grid_search input").focus().select();
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            self.$el.find("#to_time").datepicker({
                classes: "",
                language: "vi",
                startDate: new Date(),
                dateFormat: "dd/mm/yyyy",
                position: "bottom left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                onSelect: function (datetime) {
                    let timestamp = Helper.stringToTimestampSecond(datetime);
                    self.filterObj['to_time'] = timestamp;
                    self.fetchData();
                    self.$el.find("#grid_search input").focus().select();
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });

            let year = new Date().getFullYear();

            self.$el.find("#from_time").datepicker().data("datepicker").selectDate(
                new Date(year, 0, 1, 0, 0, 0, 0));
            self.$el.find("#to_time").datepicker().data("datepicker").selectDate(
                new Date(new Date(year + 1, 0, 1, 0, 0, 0, 0).getTime() - 1));
            self.selectize_employee();

            self.$el.find('#btn_export_excel').unbind("click").bind("click", function () {
                let url = (self.getApp().serviceURL || "") + self.urlPrefix + "export_excel/time_sheet" +
                    "?excel=true&results_per_page=10000&from_time=" + self.filterObj['from_time']
                    + "&to_time=" + self.filterObj['to_time'];
                window.open(url, "_blank");
            });
        },
        register_button: function (params) {
            let nav_active_id = Backbone.history.getFragment();
            console.log("nav_active_id==========================", nav_active_id);
            this.$el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
            this.$el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
        },
        fetchData: function () {
            var self = this;
            var query_filter = "";
            if (!!self.filterObj['status']) {
                query_filter = query_filter + "&status=" + self.filterObj['status'];
            }
            if (!!self.filterObj['project_id']) {
                query_filter = query_filter + "&project_id=" + self.filterObj['project_id'];
            }
            if (!!self.filterObj['employee_id']) {
                query_filter = query_filter + "&employee_id=" + self.filterObj['employee_id'];
            }
            if (!!self.filterObj['from_time']) {
                query_filter = query_filter + "&from_time=" + self.filterObj['from_time'];
            }
            if (!!self.filterObj['to_time']) {
                query_filter = query_filter + "&to_time=" + self.filterObj['to_time'];
            }

            let text_search = self.$el.find("#grid_search input").val().trim();
            if (!!text_search) {
                query_filter = query_filter + "&name_for_search=" + self.getApp().convert_khongdau(text_search);
            }
            let path = self.getApp().serviceURL + self.urlPrefix + self.pathCollectionName +
                "?results_per_page=1000" + query_filter;
            $.ajax({
                // url: self.serviceURL + '/user/current_user',
                url: path,
                dataType: "json",
                success: function (data) {
                    self.renderGanttChartView(data.tasks);
                },
                error: function (XMLHttpRequest, xhr, errorThrown) {
                    self.getApp().notify(XMLHttpRequest.responseJSON.error_message, { type: "danger" });
                }
            });
        },
        renderGanttChartView: function (objects) {
            var self = this;
            var tasks_employees = objects;
            let employeeids_map = {};
            let employeeord = 0;

            if ((!tasks_employees) || (tasks_employees.length == 0)) {
                self.gantt_data = [];
                self.ganttChart.refreshData();
                self.handleClickLines();
            }
            if (!((!!tasks_employees) && (tasks_employees.length > 0))) { return false; }


            self.gantt_data = [];
            let task_quantity = {};
            let task_recordID = {};
            let task_recordID_count = 1;
            let sub_task_ord = {};

            for (var i = 0; i < tasks_employees.length; i++) {
                if (!tasks_employees[i]?.start_time) {
                    continue;
                }
                let task_key = "temp_key";
                if (!!tasks_employees[i]?.assignee_id) {
                    task_key = tasks_employees[i].assignee_id;
                } else {
                    task_key = tasks_employees[i].id;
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

            for (var i = 0; i < tasks_employees.length; i++) {
                if (!tasks_employees[i]?.start_time) {
                    continue;
                }

                let temp_record_id = i + 1;
                if (!!employeeids_map[tasks_employees[i].assignee_id]) {
                    temp_record_id = employeeids_map[tasks_employees[i].assignee_id];
                } else {
                    employeeids_map[tasks_employees[i].assignee_id] = i + 1;
                    employeeord += 1;
                }
                let row_data = {};
                let row_name = '<div class="row_name_cont"><div class="row_name_item">' + employeeord + '. ' + (tasks_employees[i].assignee_name || "(No employees)") + '</div></div>';
                // row_name = `<div class="displayflex"><div style="width: 10% !important; border-right: solid 0.5px #AAAAAA; text-align: center; font-weight: normal;">${sub_task_ord[tasks_employees[i].employee_uid] ?? sub_task_ord_def}</div><div style="padding-left: 6px; width: 90% !important; font-weight: normal;">${tasks_employees[i].employee_name}</div></div>`;

                var start_time = tasks_employees[i].start_time * 1000;
                var end_time = start_time + 1;
                if (!!tasks_employees[i]?.end_time) {
                    end_time = tasks_employees[i].end_time * 1000;
                }

                var status = '';
                list_status.forEach(element => {
                    if (tasks_employees[i].status == element.value) {
                        status = element.text;
                    }
                });

                let row_color = '';
                if (tasks_employees[i].status == 1) {
                    row_color = background_colors[0];
                } else if ([2, 3, 4].includes(tasks_employees[i].status)) {
                    row_color = background_colors[1];
                } else if (tasks_employees[i].status == 5) {
                    row_color = background_colors[2];
                } else if (tasks_employees[i].status == 6) {
                    row_color = background_colors[3];
                }
                if (tasks_employees[i].end_time < Date.now() / 1000 && tasks_employees[i].status != 5
                    && tasks_employees[i].status != 6) {
                    row_color = background_colors[4];
                }

                row_data["recordID"] = temp_record_id;
                // row_data["recordID"] = tasks_employees[i].employee_uid
                row_data["row"] = row_name;

                row_data["uuid"] = tasks_employees[i].id;
                row_data["dataBundle"] = {
                    "uuid": tasks_employees[i].id,
                    "parent_id": tasks_employees[i].parent_task_id ?? "",
                    "project_id": tasks_employees[i].project_id ?? ""
                };
                row_data["bgcolor"] = row_color;
                row_data["start"] = start_time;
                row_data["end"] = end_time;
                row_data["height"] = line_height[tasks_employees[i]?.priority || 0];

                let project_name = !!tasks_employees[i]?.project_name ? tasks_employees[i].project_name : '';
                row_data["tooltip"] = `<div class="bootstrap-css">
                    <div>${tasks_employees[i]?.name ?? ''}</div>
                    <div class="d-flex align-items-center justify-content-between">
                    <div class="">${moment.unix(tasks_employees[i]?.start_time ?? '').format("DD/MM/YYYY hh:mm")} - ${moment.unix(tasks_employees[i]?.end_time ?? '').format("DD/MM/YYYY hh:mm")}</div>
                    <div class="text-info ms-3">${status ?? ''}</div></div>
                    <div class="">${project_name}</div>                  
                </div>`;
                self.gantt_data.push(row_data);
            }
            self.ganttChart.refreshData();
            self.handleClickLines();
        },
        init_gantt_chart: function () {
            var self = this;
            self.$el.find("#gantt_chart").html("");
            function refreshFunction() {
                return self.gantt_data;
            }
            //Parameters that the chart expects
            let params = {
                sidebarHeader: "",
                noDataFoundMessage: "Records not found",
                startTimeAlias: "start",
                endTimeAlias: "end",
                idAlias: "recordID",
                rowAlias: "row",
                linkAlias: null,
                tooltipAlias: "tooltip",
                chartType: "month",
                templateColumnWidth: "300px",
                translateLang: {
                    "hour": "hour", "day": "day", "week": "week",
                    "month": "Month", "quarter": "Quarter", "year": "Year"
                },
                use_monthday_text: true,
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
                let project_task_id = this.dataset.uuid;
                let project_id = this.dataset.project_id;
                self.open_task({
                    "id": project_task_id,
                    "project_id": project_id
                });

                // let taskDialogView = new TaskDialogView({
                //     viewData: { "id": project_task_id }
                // });
                // taskDialogView.on("saveTask", function (event) {
                //     console.log("eventAddTask===============", event);
                //     self.fetchData();
                // });
                // taskDialogView.dialog();
            });
        },
        load_project: function (query = '', callback) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            let extra_params = '';
            // if (!!object?.nam_bao_cao) {
            //     extra_params = extra_params + "&nam_chi_tieu=" + object?.nam_bao_cao;
            // }
            var url = (self.getApp().serviceURL || "") + "/api/v1/project?results_per_page=15" +
                extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    // console.log("response_user_compact================", response);
                    callback(response.objects);
                },
                error: function () {
                    callback();
                },
            });
        },
        selectize_project: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#project_id").selectize({
                maxItems: 1,
                // maxItems: 20,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: 'Choose project..',
                selectOnTab: true,
                // delimiter: ",",
                // persist: false,
                load: function (query, callback) {
                    self.load_project(query, callback);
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
                    self.filterObj['project_id'] = value;
                    self.fetchData();
                },
                onItemRemove: function () {
                    self.filterObj['project_id'] = null;
                    self.fetchData();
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
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/employee?results_per_page=10" +
                extra_params + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    // console.log("response_user_compact================", response);
                    callback(response.objects);
                },
                error: function () {
                    callback();
                },
            });
        },
        selectize_employee: function (input_id) {
            var self = this;
            var count = 0;
            var $select = self.$el.find("#employee_id").selectize({
                maxItems: 1,
                // maxItems: 20,
                // plugins: ["remove_button"],
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "employee_no", "email", "nick_name"],
                preload: true,
                placeholder: gonrinApp().translate("Choose") + " " +
          gonrinApp().translate("Employee").toLowerCase() + ' ...',
                selectOnTab: true,
                // delimiter: ",",
                // persist: false,
                load: function (query, callback) {
                    self.load_employee(query, callback);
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
                    self.filterObj['employee_id'] = value;
                    self.fetchData();
                },
                onItemRemove: function () {
                    self.filterObj['employee_id'] = null;
                    self.fetchData();
                }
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
                self.fetchData();
            });
            openTaskDialogView.on("add_sub_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.on("open_task", function (event) {
                self.open_task(event);
            });
            openTaskDialogView.dialog({ "size": "large" });
        },

    });
});