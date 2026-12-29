define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/timesheet_collection.html');
    let menu_template = require('text!app/menu/menu_payroll_view.html');
    // var schema = require('json!schema/TimesheetSchema.json');
    var nums_per_page_lst = require('json!constant/nums_per_page.json');
    var table_data = [];
    var not_permission_tpl = require('text!app/common/notification_content/not_permission.html');
    let no_records_found = require('text!app/common/notification_content/no_records_found.html');

    var month_of_year_lst = require('json!constant/month_of_year.json');
  month_of_year_lst = month_of_year_lst.map(moy_obj => ({
    ...moy_obj, ...{ "text": gonrinApp().translate(moy_obj.text) }
  }));
    var timekeeping_signals = null;

    return Gonrin.View.extend({
        template: template,
        // modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "timesheet",
        path_collection_name: "timesheet",
        container: "#timesheet_container",
        filterObj: {},
        tools: [],
        page: 1,
        uiControl: {},
        render: function () {
            var self = this;
            this.getApp().showloading();
            // if (!((self.getApp().hasRole('admin')))) {
            // if (!((self.getApp().userHasRole('admin')))) {                
            //     self.$el.html(not_permission_tpl);
            //     this.getApp().hideloading();
            //     return false;
            // }
            self.$el.find("#menu-container").html(menu_template);
            self.page = 1;
            timekeeping_signals = null;
            self.filterObj = {};
            table_data = {};
            self.handleReloadCollection = Date.now();
            self.$el.find("#title_collection").html("Bảng chấm công");
            self.$el.find("#grid_search").val("");
            self.$el.find("#grid_search").attr({ "placeholder": "Tìm kiếm.." });
            let $textEl = self.$el.find("#grid_search");
            let time_outs = [];
            let stored_val = null;
            $textEl.unbind("keyup").bind("keyup", function (event) {
                if (stored_val !== $textEl.val()) {
                    time_outs.push(setTimeout(function () {
                        self.fetchData(self.page, 10, $textEl.val());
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

            self.registerEvents();
            self.fetchData();
            // var startTime = startDate.getTime(), endTime = endDate.getTime();
            // for(loopTime = startTime; loopTime < endTime; loopTime += 86400000)
            // {
            //     var loopDay=new Date(loopTime)
            //     //use loopDay as you wish
            // }
            return this;
        },        
        fetchData: function (page = 1, pageSize = 10, query = '') {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } }
            ];

            let param_ = self.getFilterObj();
            let sheet_year = self.$el.find("#sheet_year").val();
            let sheet_month = self.$el.find("#sheet_month").data("gonrin").getValue();

            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            var url = (self.getApp().serviceURL || "") + self.urlPrefix + self.path_collection_name +
                "?page=" + page + "&results_per_page=" + pageSize + param_ +
                "&sheet_year=" + sheet_year + "&sheet_month=" + sheet_month;
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (data) {
                    self.$el.find("#timesheet_container").html(no_records_found);
                    self.$el.find('.num_results').text('Total: ' + data.num_results);
                    console.log('data============================', data);
                    table_data = data.objects;
                    self.render_table();
                    self.controlPagination(data.page, pageSize, data.total_pages);
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("Before navigate login");
                    self.$el.find("#timesheet_container").html(no_records_found);
                },
                complete: function (params) {
                    self.getApp().hideloading();
                }
            });
        },
        controlPagination: function (page = 1, pageSize = 8, totalPages = 1) {
            var self = this;
            if (totalPages > 1) {
                self.$el.find("#pagination").pagination({
                    refresh: false,
                    context: null,
                    page: page,
                    pageSize: pageSize,
                    totalPages: totalPages,
                    onChangePage: function (event) {
                        console.log('event====================', event);
                        var newPage = event.page;
                        self.page = newPage;
                        let newpageSize = pageSize;
                        self.fetchData(newPage, newpageSize);
                    },
                    onLoad: function () {
                    }
                });
                self.$el.find("#pagination").closest(".row").show();
            } else {
                self.$el.find("#pagination").closest(".row").hide();
            }
        },
        reloadCollection: function () {
            // handleReloadCollection
            var self = this;
            self.getApp().showloading();
            if (Date.now() - self.handleReloadCollection > 300) {
                setTimeout(() => {
                    self.fetchData();
                }, 200);
                self.handleReloadCollection = Date.now();
            }
            self.getApp().hideloading();
        },
        getFilterObj: function () {
            var self = this;
            var param_ = '';
            var search_name = self.$el.find("#grid_search").val().trim();
            if (!!search_name) {
                param_ = param_ + '&name_for_search=' + self.getApp().convert_khongdau(search_name);
            }
            for (const key in self.filterObj) {
                if (Object.hasOwnProperty.call(self.filterObj, key) && self.filterObj[key] !== null & self.filterObj[key] !== undefined) {
                    param_ = param_ + "&" + key + "=" + self.filterObj[key];
                }
            }
            return param_;
        },
        post_data: function (data_post = null) {
            var self = this;
            if (!data_post) {
                return false;
            }
            // let data = JSON.stringify(stored_data_model);
            let path = self.getApp().serviceURL + self.urlPrefix + self.path_collection_name;

            $.ajax({
                url: path,
                type: "POST",
                data: JSON.stringify(data_post),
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
                    if (!!data_post?.key && data_post.key == 'dtotal') {
                        self.fetchData();
                    }
                },
                error: function (request, textStatus, errorThrown) {
                    //console.log(request);
                    try {
                        self.getApp().notify($.parseJSON(request.responseJSON).error_message);
                    } catch (err) {
                        self.getApp().notify({ message: 'Có lỗi xảy ra lưu, vui lòng thử lại sau' }, { type: "danger" });
                    }
                }
            });
        },
        register_button: function (params) {
            let nav_active_id = Backbone.history.getFragment();
            this.$el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
            this.$el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
        },
        registerEvents: function () {
            var self = this;
            self.register_button();

            const day_now = new Date();
            let year_ = day_now.getFullYear();

            self.$el.find("#sheet_year").val(year_).change();
            self.$el.find('#sheet_month').combobox({
                textField: "text",
                valueField: "value",
                dataSource: month_of_year_lst
            });

            let month_ = day_now.getMonth();
            self.$el.find("#sheet_month").data("gonrin").setValue((month_ + 1));


            self.$el.find('#investor_export_excel').unbind("click").bind("click", function () {
                var token = storejs.get('X-USER-TOKEN');
                if (!token) {
                    return false;
                }
                var url = "/admin/api/v1/investor_export_excel?excel=true&user_token=" + token;
                window.open(url, "_blank");
            });

            self.$el.find('#refresh_filter').unbind("click").bind("click", function () {
                self.reloadCollection();
            });

            self.$el.find('#clear_filter').unbind("click").bind("click", function () {
                self.$el.find("#grid_search").val('');
                self.$el.find("#khu_vuc_id")[0].selectize.clear();
                self.$el.find("#don_vi_id")[0].selectize.clear();
                self.$el.find("#khoi_ban_id")[0].selectize.clear();

                self.filterObj = {};
                self.reloadCollection();
            });

            self.$el.find('#nums_per_page').combobox({
                textField: "text",
                valueField: "value",
                dataSource: nums_per_page_lst,
                value: "10"
            });
            self.$el.find('#nums_per_page').on('change.gonrin', function (event) {
                console.log('event.value==', event.value);
                self.uiControl.pagination.page = 1;
                self.uiControl.pagination.pageSize = event.value;
                self.reloadCollection();
                self.$el.find("#grid_search").focus().select();
            });


            self.selectize_khu_vuc();
            self.selectize_don_vi();
            self.selectize_khoi_ban();
        },
        selectize_timekeeping_signal: function (list_) {
            var self = this;
            // var count = 0;
            var $select = self.$el.find("[data-key]input").selectize({
                maxItems: 1,
                valueField: "code",
                labelField: "code",
                searchField: ["code"],
                preload: true,
                placeholder: '',
                selectOnTab: true,
                options: list_,
                // load: function (query, callback) {
                //     self.load_department(query, callback, 1);
                // },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' + (item.code ? '<span class="name">' +
                            escape(item.code) + '</span>' : '') + '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item?.code ? text + item.code : text);
                        return '<div class="border-bottom">' + '<div class="px-0 item_option_selectize">'
                            + text + '</div>' + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    let key = self.$el.find(this.$input).data("key");
                    let sheetid = self.$el.find(this.$input).closest('tr').data("sheetid");
                    let employee_id = self.$el.find(this.$input).closest('tr').data("employeeid");
                    let data_post = {
                        sheetid: sheetid,
                        employee_id: employee_id,
                        key: key,
                        value: value
                    };
                    self.post_data(data_post);
                },
                onItemRemove: function () {
                    let key = self.$el.find(this.$input).data("key");
                    let sheetid = self.$el.find(this.$input).closest('tr').data("sheetid");
                    let employee_id = self.$el.find(this.$input).closest('tr').data("employeeid");
                    let data_post = {
                        sheetid: sheetid,
                        employee_id: employee_id,
                        key: key,
                        value: null
                    };
                    self.post_data(data_post);
                }
            });

            // self.$el.find('[data-key]input').on('change.gonrin', function (event) {
            //     console.log('event.value==', event.value);
            //     console.log("THIS=============", this);
            //     let key = this.dataset.key;
            //     let sheetid = self.$el.find(this).closest('tr').data("sheetid");
            //     let employee_id = self.$el.find(this).closest('tr').data("employeeid");
            //     // console.log("sheetid=============", sheetid, employee_id);
            //     let data_post = {
            //         sheetid: sheetid,
            //         employee_id: employee_id,
            //         key: key,
            //         value: event.value
            //     };
            //     self.post_data(data_post);
            // });
        },
        render_table: function (data = {}, start_time = 21) {
            var self = this;
            self.$el.find(self.container).html('');
            let the_year = self.$el.find("#sheet_year").val();
            let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;

            if (!the_year || !the_month) {
                return false;
            }

            let days_html = '';
            let count_days = new Date(the_year, the_month, 0).getDate();
            for (let index = 1; index <= count_days; index++) {
                let weekday = new Date(the_year, the_month, index).getDay();
                let weekday_str = 'T' + (weekday + 1);

                if (weekday == 0) {
                    weekday_str = 'CN';
                }

                days_html = days_html + `<th class="text-center" colspan="1" style="width: 60px;">
                <div>${index}/${the_month + 1}</div><div>${weekday_str}</div></th>`;
            }
            let table_html = `<table class="table table-timesheet border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1" style="width: 40px;">#</th>
                        <th class="text-center" colspan="1" style="width: 100px;">Mã số</th>
                        <th class="text-center" colspan="1" style="width: 300px;">Họ tên</th>                        
                        <th class="text-center" colspan="1" style="width: 60px;"> &#8721; </th>
                        ${days_html}
                        <th class="text-center" colspan="1" style="width: 100px;">Ngày công</th>
                        <th class="text-center" colspan="1" style="width: 100px;">Không phép</th>
                        <th class="text-center" colspan="1" style="width: 100px;">Công CN</th>
                        <th class="text-center" colspan="1" style="width: 100px;">Công lễ</th>
                        <th class="text-center" colspan="1" style="width: 100px;">Tổng công</th>
                    </tr>
                </thead>
                <tbody>

                </tbody>
            </table>`;
            self.$el.find(self.container).html(table_html);
            table_data.forEach((element, index) => {
                self.render_employee_row(element, { stt: index, days: count_days });
            });

            let query_filter = {
                "filters": {},
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            let url = (self.getApp().serviceURL || "") + "/api/v1/timekeeping?results_per_page=50"
                + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
            $.ajax({
                url: url,
                type: "GET",
                dataType: "json",
                success: function (response) {
                    self.selectize_timekeeping_signal(response.objects);
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    console.log("Before navigate login");
                }
            });

        },
        render_employee_row: function (employee_data = {}, extra_data = { days: 30 }) {
            var self = this;
            let days_html = '';
            let the_year = self.$el.find("#sheet_year").val();
            let the_month = self.$el.find("#sheet_month").data("gonrin").getValue() - 1;
            if (!the_year || !the_month) {
                return false;
            }
            for (let index = 1; index <= extra_data.days; index++) {
                let weekday = new Date(the_year, the_month, index).getDay();
                let background_color = 'background-color: #f0f8ff;';
                if (weekday == 6) { background_color = 'background-color: #0bfa0b2c;'; }
                if (weekday == 0) { background_color = 'background-color: #fa270b2c;'; }
                days_html = days_html +
                    `<td class="text-center" colspan="1" style="width: 40px; ${background_color}">
                <input type="text" value="${employee_data[`d${index}`] ?? ''}" class="form-control d${index}" data-key="d${index}" ></td>`;
            }
            let row_html = `<tr class="" data-weekday="1" data-sheetid="${employee_data?.id ?? ''}" 
                data-employeeid="${employee_data?.employee_id ?? ''}">
                <td class="text-center" colspan="1" style="width: 40px;">${(extra_data?.stt + 1) ?? 1}</td>
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.employee_code ?? ''}</td>
                <td class="px-75" colspan="1" style="width: 300px;">${employee_data?.employee_name ?? ''}</td>                        
                <td class="text-center" colspan="1" style="width: 60px;">
                    <input type="text" class="form-control" data-key="dtotal"></td>
                ${days_html}
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.ngay_cong ?? ''}</td>
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.khong_phep ?? ''}</td>
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.cong_cn ?? ''}</td>
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.cong_le ?? ''}</td>
                <td class="text-center" colspan="1" style="width: 100px;">${employee_data?.tong_cong ?? ''}</td>
            </tr>`;

            self.$el.find(self.container).find('table tbody').append(row_html);

        },
        load_department: function (query = '', callback, level = 1) {
            var self = this;
            var arr_filters = [
                { 'deleted': { '$eq': false } },
                { 'level': { '$eq': level } }
            ];
            if (!!query) {
                arr_filters.push({
                    "$or": [
                        { 'name_for_search': { '$likeI': query } },
                        { 'code': { '$likeI': query } }
                    ]
                });
            }
            console.log("load_department", query, level, self.filterObj);
            if (level == 3 && !!self.filterObj["don_vi_id"]) {
                arr_filters.push({ 'parent_id': { '$eq': self.filterObj["don_vi_id"] } });
            }
            if (level == 2 && !!self.filterObj["khu_vuc_id"]) {
                arr_filters.push({ 'parent_id': { '$eq': self.filterObj["khu_vuc_id"] } });
            }
            var query_filter = {
                "filters": {
                    "$and": arr_filters
                },
                "order_by": [{ "field": "created_at", "direction": "asc" }]
            };
            var url =
                (self.getApp().serviceURL || "") + "/api/v1/department?results_per_page=7" + (query_filter ? "&q=" + JSON.stringify(query_filter) : "");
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
        selectize_khu_vuc: function (input_id) {
            var self = this;
            // var count = 0;
            var $select = self.$el.find("#khu_vuc_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: 'Chọn ..',
                selectOnTab: true,
                load: function (query, callback) {
                    self.load_department(query, callback, 1);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item?.code ? text + item.code + '- ' : text);
                        text = (item?.name ? text + item.name : text);
                        return '<div class="px-2 border-bottom">' + '<div class="float-left px-0 item_option_selectize">'
                            + text + '</div>' + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    self.filterObj['khu_vuc_id'] = value;
                    self.$el.find('#don_vi_id')[0].selectize.clear();
                    self.$el.find("#don_vi_id")[0].selectize.clearOptions();
                    self.$el.find('#don_vi_id')[0].selectize.load(function (callback) {
                        self.load_department('', callback, 2);
                    });
                    self.$el.find('#don_vi_id')[0].selectize.focus();
                    self.$el.find('#khoi_ban_id')[0].selectize.clear();
                    self.$el.find("#khoi_ban_id")[0].selectize.clearOptions();
                },
                onItemRemove: function () {
                    delete self.filterObj['khu_vuc_id'];
                    self.$el.find('#don_vi_id')[0].selectize.clear();
                    self.$el.find("#don_vi_id")[0].selectize.clearOptions();
                    self.$el.find('#don_vi_id')[0].selectize.load(function (callback) {
                        self.load_department('', callback, 2);
                    });
                    self.$el.find('#don_vi_id')[0].selectize.focus();
                    self.$el.find('#khoi_ban_id')[0].selectize.clear();
                    self.$el.find("#khoi_ban_id")[0].selectize.clearOptions();
                }
            });
        },
        selectize_don_vi: function (input_id) {
            var self = this;
            var $select1 = self.$el.find("#don_vi_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: 'Chọn ..',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_department(query, callback, 2);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item?.code ? text + item.code + '- ' : text);
                        text = (item?.name ? text + item.name : text);
                        return '<div class="px-2 border-bottom">' + '<div class="float-left px-0 item_option_selectize">'
                            + text + '</div>' + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    // let obj = self.$el.find("#don_vi_id")[0].selectize.options[value];
                    self.filterObj['don_vi_id'] = value;
                    self.$el.find('#khoi_ban_id')[0].selectize.clear();
                    self.$el.find("#khoi_ban_id")[0].selectize.clearOptions();
                    self.$el.find('#khoi_ban_id')[0].selectize.load(function (callback) {
                        self.load_department('', callback, 3);
                    });
                    self.$el.find('#khoi_ban_id')[0].selectize.focus();
                },
                onItemRemove: function () {
                    delete self.filterObj['don_vi_id'];
                    self.$el.find('#khoi_ban_id')[0].selectize.clear();
                    self.$el.find("#khoi_ban_id")[0].selectize.clearOptions();
                    self.$el.find('#khoi_ban_id')[0].selectize.load(function (callback) {
                        self.load_department('', callback, 3);
                    });
                    self.$el.find('#khoi_ban_id')[0].selectize.focus();
                }
            });
        },
        selectize_khoi_ban: function (input_id) {
            var self = this;
            var $select2 = self.$el.find("#khoi_ban_id").selectize({
                maxItems: 1,
                valueField: "id",
                labelField: "name",
                searchField: ["name", "name_for_search", "code"],
                preload: true,
                placeholder: 'Chọn ..',
                selectOnTab: true,

                load: function (query, callback) {
                    self.load_department(query, callback, 3);
                },
                render: {
                    item: function (item, escape) {
                        return '<div class="item">' +
                            (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
                            '</div>';
                    },
                    option: function (item, escape) {
                        var text = "";
                        text = (item?.code ? text + item.code + '- ' : text);
                        text = (item?.name ? text + item.name : text);
                        return '<div class="px-2 border-bottom">' + '<div class="float-left px-0 item_option_selectize">'
                            + text + '</div>' + '</div>';
                    }
                },
                onItemAdd: function (value, $item) {
                    // let obj = self.$el.find("#khoi_ban_id")[0].selectize.options[value]
                    self.filterObj['department_id'] = value;
                    self.reloadCollection();
                },
                onItemRemove: function () {
                    delete self.filterObj['department_id'];
                    self.reloadCollection();
                }
            });
        },
    });

});



