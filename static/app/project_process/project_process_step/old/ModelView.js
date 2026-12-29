define(function(require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/add_task_dialog.html'),
        schema = require('json!schema/TaskSchema.json');
    // var ProvinceModelDialogView = require('app/view/province/ModelDialogView');


    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        pathCollectionName: "task",
        tools: [

        ],
        uiControl: {
            
        },
        validateData: function() {
            return true;
        },
        render: function() {
            var self = this;
            var id = this.getApp().getRouter().getParam("id");
            if (id) {
                //progresbar quay quay
                this.model.set('id', id);
                this.model.fetch({
                    success: function(data) {
                        self.registerEvents();
                        // self.selectizeCategory();
                        self.applyBindings();
                    },
                    error: function() {
                        self.getApp().notify("Get data Eror");
                    },
                });
            } else {
                // self.$el.find('#delete')
                self.$el.find('#delete').hide();
                self.registerEvents();
                // self.selectizeCategory();
                self.applyBindings();
                // self.selectizeProduct();
                // self.selectizeUsage();
            }
        },

        addCustomer: function(){
            var self = this;
            let rand_id = self.genTempId();
            let html_add_customer = `
            <div class="mt-1" id="${rand_id}">
                <div class="row">
                    <div class="col-5">
                        <label>Chọn khách hàng</label>
                        <select class="form-control" id="customer_${rand_id}"></select>
                    </div>
                    <div class="col-5">
                        <label>Người liên hệ</label>
                        <select class="form-control" id="contact_${rand_id}"></select>
                    </div>
                    <div class="col-2 d-flex align-items-end mb-1">
                        <button class="btn btn-sm btn-danger" id="delete_${rand_id}" data-delete="" data-id="${rand_id}">
                        Xóa
                        </button>
                    </div>
                </div>
            </div>`;
            self.$el.find("#customer-block").append(html_add_customer);
            self.registerDeleteEvents();
        },

        registerDeleteEvents: function(){
            var self = this;
            self.$el.find("[data-delete]").unbind("click").bind("click", function(){
                self.deleteCustomer(this);
            });
        },

        deleteCustomer: function(element){
            var self = this;
            let delete_el_id = self.$el.find(element).attr("data-id");
            self.$el.find("#"+delete_el_id).remove();
        },

        genTempId: function () {
            var self = this;
            let random_id = Math.floor((Math.random() * 1000000));
            let temp_id_0 = "temp_id_" + random_id;
            // if (!!self.temp_id_list.includes(temp_id_0)) { self.genTempId(); }
			// self.temp_id_list.push(temp_id_0);
            return temp_id_0;
        },

        registerEvents: function() {
            var self = this;
            let start_time = self.model.get("start_time") ? self.model.get("start_time") : null;
            self.$el.find('#start_time').datetimepicker({
                format: "DD/MM/YYYY HH:mm",
                minDate: moment(),
                // format: "YYYY-MM-DDTHH:mm:SS",
                textFormat: "DD/MM/YYYY",
                extraFormats: ['DDMMYYYY'],
                // widgetPositioning: { "vertical": "bottom" },
                parseInputDate: function (val) {
                    var value_date = gonrinApp().parseDate(val);
                    console.log("rendate______1",value_date);
                    return value_date;
                },
                parseOutputDate: function (date) {
                    console.log("rendate2________",date.unix());
                    return date.unix();
                },
            });
            self.$el.find('#start_time').data("gonrin").setValue(start_time);
            let end_time = self.model.get("end_time") ? self.model.get("end_time") : null;
            self.$el.find('#end_time').datetimepicker({
                format: "DD/MM/YYYY HH:mm",
                minDate: moment(),
                // format: "YYYY-MM-DDTHH:mm:SS",
                textFormat: "DD/MM/YYYY",
                extraFormats: ['DDMMYYYY'],
                // widgetPositioning: { "vertical": "bottom" },
                parseInputDate: function (val) {
                    var value_date = gonrinApp().parseDate(val);
                    console.log("rendate______1",value_date);
                    return value_date;
                },
                parseOutputDate: function (date) {
                    console.log("rendate2________",date.unix());
                    return date.unix();
                },
            });
            self.$el.find('#end_time').data("gonrin").setValue(end_time);
            self.$el.find("#save").unbind("click").bind("click", function() {
                self.saveModel();
            });
            self.$el.find('#back').click(function() {
                Backbone.history.history.back();
            });
            self.$el.find("#delete").unbind("click").bind("click", function() {
                self.model.destroy({
                    success: function(model, response) {
                        self.getApp().notify('Xoá dữ liệu thành công');
                        // self.getApp().getRouter().navigate("OrganizationProv/collection");
                        self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                    },
                    error: function(model, xhr, options) {
                        self.getApp().notify('Xoá dữ liệu không thành công!');
                    }
                });
            });
            self.$el.find("#add-customer").unbind("click").bind("click", function(){
                self.addCustomer();
            });
        },

        saveModel: function() {
            var self = this;
            if (self.validateData()) {
                self.model.save(null, {
                    success: function(model, respose, options) {
                        self.getApp().notify({ message: self.getApp().translate("save_successfully") }, { type: "success" });                                       
                        self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
                    },
                    error: function(model, xhr, options) {
                        self.getApp().notify('Save Error!');

                    }
                });
            } else {
                self.getApp().notify({ message: 'Information invalid!' }, { type: "danger" });
            }
        },
        // selectizeProduct: function () {
        //     var self = this;
        //     var $select = self.$el.find("#product_name").selectize({
        //         maxItems: 1,
        //         valueField: "name",
        //         labelField: "name",
        //         searchField: ["name"],
        //         preload: true,
        //         placeholder: 'Chọn sản phẩm',
        //         selectOnTab: true,

        //         load: function (query, callback) {
        //             self.loadProduct('', callback);
        //         },
        //         render: {
        //             item: function (item, escape) {
        //                 console.log("tiem__________",item);
        //                 return '<div class="item">' +
        //                     (item.name ? '<span class="name">' + escape(item.name) + '</span>' : '') +
        //                     '</div>';
        //             },
        //             option: function (item, escape) {
        //                 // console.log("item___ren",item)
        //                 var text = "";
        //                 text = (item.name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.name + '</div>' : '');
        //                 return '<div class=" px-2 border-bottom">' + text + '</div>';
        //             }
        //         },
        //         onItemAdd: function (value, $item) {
        //             var obj = $select[0].selectize.options[value];
        //             self.model.set({
        //                 "product_id": obj.id
        //             });
        //         },
        //         // onItemRemove: function () {
        //         //     self.model.set({
        //         //         "blog_id": null
        //         //     });
        //         //     // self.controlSelectize();
        //         // }
        //     });
        // },
    
        // selectizeUsage: function () {
        //     var self = this;
        //     var $select = self.$el.find("#usage_name").selectize({
        //         maxItems: 1,
        //         valueField: "usage_name",
        //         labelField: "usage_name",
        //         searchField: ["usage_name"],
        //         preload: true,
        //         placeholder: 'Chọn dịch vụ',
        //         selectOnTab: true,

        //         load: function (query, callback) {
        //             self.loadUsage('', callback);
        //         },
        //         render: {
        //             item: function (item, escape) {
        //                 return '<div class="item">' +
        //                     (item.usage_name ? '<span class="name">' + escape(item.usage_name) + '</span>' : '') +
        //                     '</div>';
        //             },
        //             option: function (item, escape) {
        //                 // console.log("item___ren",item)
        //                 var text = "";
        //                 text = (item.usage_name ? '<div class=" float-left px-0" style="display:block ; font-size: 16px;">' + item.usage_name + '</div>' : '');
        //                 return '<div class=" px-2 border-bottom">' + text + '</div>';
        //             }
        //         },
        //         onItemAdd: function (value, $item) {
        //             var obj = $select[0].selectize.options[value];
        //             self.model.set({"usage_id": obj.id});
        //             self.model.set({
        //                 "price": obj.usage_type == "consumable" ? obj.recurring_price : obj.fixed_price
        //             });
        //             if (obj.usage_type == 'consumable') {
        //                 document.querySelector('#price').value = obj.recurring_price + '% mỗi giao dịch';
        //             } else {
        //                 document.querySelector('#price').value = obj.fixed_price + ' VNĐ';
        //             };
        //         },
        //         onItemRemove: function () {
        //             self.model.set({
        //                 "price": null
        //             });
        //             // self.controlSelectize();
        //         }
        //     });
        // },
    });
});