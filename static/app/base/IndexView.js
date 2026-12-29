define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var template = require("text!./tpl/index.html");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var CONSTANT = require("app/common/Constants");

  let INTERACTIVE_VERB_MAP = {
    create_account:
      '<span class="btn btn-success btn-xs mr-1" style="border-radius: 3px;">tạo tài khoản</span>',
    update_account:
      '<span class="btn btn-primary btn-xs mr-1" style="border-radius: 3px;">cập nhật tài khoản</span>',
    sms: '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">nhắn tin</span>',
    call: '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">thực hiện cuộc gọi</span>',
    chat: '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">nhắn tin</span>',
    cmt: '<span class="btn btn-warning btn-xs ml-1 mr-1" style="border-radius: 3px;">comment</span>',
    like: '<span class="btn btn-warning btn-xs ml-1 mr-1" style="border-radius: 3px;">thích</span>',
    love: '<span class="btn btn-pink btn-xs ml-1 mr-1" style="border-radius: 3px;">yêu thích</span>',
    feedback:
      '<span class="btn btn-danger btn-xs ml-1 mr-1" style="border-radius: 3px;">Phản ánh/Góp ý</span>',
    buy: '<span class="btn btn-success btn-xs ml-1 mr-1" style="border-radius: 3px;">mua hàng</span>',
    return_item:
      '<span class="btn btn-danger btn-xs ml-1 mr-1" style="border-radius: 3px;">trả hàng</span>',
    make_order:
      '<span class="btn btn-success btn-xs ml-1 mr-1" style="border-radius: 3px;">mua hàng</span>',
    care: '<span class="btn btn-primary btn-xs mr-1" style="border-radius: 3px;">được chăm sóc</span>',
  };

  const ORDER_STATUS = {
    except:
      '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">Chờ xác nhận</span>',
    ordering:
      '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">Đơn đặt mới</span>',
    pending:
      '<span class="btn btn-warning btn-xs mr-1" style="border-radius: 3px;">Đơn chờ</span>',
    waiting:
      '<span class="btn btn-danger btn-xs mr-1" style="border-radius: 3px;">Đơn tạm hoãn</span>',
    confirm:
      '<span class="btn btn-success btn-xs mr-1" style="border-radius: 3px;">Đã xác nhận, chờ giao</span>',
    delivery:
      '<span class="btn btn-success btn-xs mr-1" style="border-radius: 3px;">Đang giao</span>',
  };

  return Gonrin.View.extend({
    template: template,
    dashboardTimeRange: null,

    render: function () {
      this.applyBindings();
      this.onInit();
      this.showRunningPromotion();
      this.loadContactLineTimeData();
      this.showTotalContact();
      this.showTotalSalesorder();

      setTimeout(() => {
        this.loadUnCompletedOrder();
      }, 500);

      setTimeout(() => {
        this.showContactRankingChart();
      }, 700);

      setTimeout(() => {
        this.loadDayRevenues();
      }, 1000);
    },

    onInit: function () {
      const self = this;
      // this.dashboardWorkstationId = localStorage.getItem('workstation_id') ? localStorage.getItem('workstation_id') : null;
      // $.ajax({
      // 	type: "GET",
      // 	url: self.getApp().serviceURL + '/api/v1/workstation',
      // 	success: function (response) {
      // 		let data = response.objects;
      // 		if (!data) {
      // 			data = [];
      // 		}

      // 		data.unshift({ workstation_name: 'Tất cả cơ sở', id: null });
      // 		self.$el.find("#dashboard_workstation_id").combobox({
      // 			textField: "workstation_name",
      // 			valueField: "id",
      // 			dataSource: data,
      // 			value: self.dashboardWorkstationId
      // 		});
      // 		self.$el.find("#dashboard_workstation_id").on('change.gonrin', (event) => {
      // 			let value = event.value;
      // 			if (!value || !value.length) {
      // 				self.dashboardWorkstationId = null;
      // 				localStorage.removeItem('workstation_id');
      // 			} else {
      // 				self.dashboardWorkstationId = value;
      // 				localStorage.setItem('workstation_id', value);
      // 			}
      // 			self.refreshDashboard();
      // 		});
      // 	},
      // 	error: function (xhr) {
      // 		self.getApp().handleError(xhr);
      // 	}
      // });

      this.dashboardTimeRange = localStorage.getItem("dashboard_time_range")
        ? localStorage.getItem("dashboard_time_range")
        : "3month";
      self.$el.find("#dashboard_time_range").combobox({
        textField: "text",
        valueField: "value",
        dataSource: [
          { text: "1 tháng gần đây", value: "1month" },
          { text: "3 tháng gần đây", value: "3month" },
          { text: "4 tháng gần đây", value: "4month" },
          { text: "6 tháng gần đây", value: "6month" },
        ],
        value: this.dashboardTimeRange,
      });
      self.$el.find("#dashboard_time_range").on("change.gonrin", (event) => {
        let value = event.value;
        // console.log('..... ', value);
        self.dashboardTimeRange = value;
        localStorage.setItem("dashboard_time_range", value);
        self.refreshDashboard();
      });
    },

    refreshDashboard: function () {
      const self = this;
      this.loadContactLineTimeData();
      // this.showRunningPromotion();
      // this.showTotalContact();
      // this.showTotalSalesorder();

      // setTimeout(() => {
      // 	self.loadUnCompletedOrder();
      // }, 500);

      // setTimeout(() => {
      // 	self.showContactRankingChart();
      // }, 700);

      // setTimeout(() => {
      // 	self.loadDayRevenues();
      // }, 1000);
    },

    showRunningPromotion: function () {
      const self = this;
      $.ajax({
        type: "GET",
        url: self.getApp().serviceURL + "/statistic/v1/promotion/count_running",
        success: function (response) {
          if (response && response.count) {
            self.$el
              .find("#count_running_campaign")
              .html(TemplateHelper.moneyFormat(response.count));
          }
        },
        error: function (xhr) {},
      });
    },

    showTotalContact: function () {
      const self = this;
      $.ajax({
        type: "GET",
        url: self.getApp().serviceURL + "/statistic/v1/contact/count",
        success: function (response) {
          if (
            response &&
            response.total !== null &&
            response.total !== undefined
          ) {
            self.$el
              .find("#total_contact_count")
              .html(TemplateHelper.moneyFormat(response.total));
          }
        },
        error: function (xhr) {},
      });
    },

    showTotalSalesorder: function () {
      const self = this;
      $.ajax({
        type: "GET",
        url: self.getApp().serviceURL + "/statistic/v1/salesorder/count",
        success: function (response) {
          if (
            response &&
            response.count !== null &&
            response.count !== undefined
          ) {
            self.$el
              .find("#total_salesorder_count")
              .html(TemplateHelper.moneyFormat(response.count));
          }
        },
        error: function (xhr) {},
      });
    },

    showContactAgeChart: function () {
      const self = this;
      loader.show();
      $.ajax({
        type: "GET",
        url:
          this.getApp().serviceURL + "/statistic/v1/contact/chart/range_of_age",
        success: function (response) {
          loader.hide();
          if (response) {
            var data = {
              datasets: [
                {
                  data: response.datasets,
                  backgroundColor: CONSTANT.COLOR_PATTERN_5,
                },
              ],
              labels: response.labels,
            };
            var ctx = self.$el.find("#statistic_contact_range_of_age");
            var myPieChart = new Chart(ctx, {
              type: "doughnut",
              data: {
                datasets: [
                  {
                    data: response.datasets,
                    backgroundColor: CONSTANT.COLOR_PATTERN,
                  },
                ],
                labels: response.labels,
              },
              options: {
                // legend: {
                // 	display: false
                // },
                plugins: {
                  labels: {
                    // render: 'label',
                    fontColor: "#fff",
                    arc: true,
                  },
                },
              },
            });
          }
        },
        error: function (xhr) {
          loader.hide();
        },
      });
    },

    showContactRankingChart: function () {
      const self = this;
      $.ajax({
        type: "GET",
        url: this.getApp().serviceURL + "/statistic/v1/contact/chart/gender",
        success: function (response) {
          loader.hide();
          if (response) {
            var data = {
              datasets: [
                {
                  data: response.datasets,
                  backgroundColor: CONSTANT.COLOR_PATTERN_5,
                },
              ],
              labels: response.labels,
            };
            var ctx = self.$el.find("#statistic_contact_gender");
            var myPieChart = new Chart(ctx, {
              type: "doughnut",
              data: {
                datasets: [
                  {
                    data: rankingChartMap.members,
                    backgroundColor: CONSTANT.COLOR_PATTERN_7,
                  },
                ],
                labels: rankingChartMap.labels,
              },
              options: {
                plugins: {
                  labels: {
                    fontColor: "#fff",
                    arc: true,
                  },
                },
              },
            });
          }
        },
        error: function (xhr) {
          loader.hide();
        },
      });
    },

    showContactRankingChart: function () {
      const self = this;
      $.ajax({
        type: "GET",
        url: this.getApp().serviceURL + "/statistic/v1/contact/ranking",
        success: function (response) {
          loader.hide();
          if (response) {
            let rankingChartMap = {
              labels: [],
              members: [],
            };
            if (Array.isArray(response)) {
              response.forEach((rank, index) => {
                rankingChartMap.labels.unshift(rank.ranking_name);
                rankingChartMap.members.unshift(rank.people_number);
              });
            }

            var ctx = self.$el.find("#statistic_contact_ranking");
            new Chart(ctx, {
              type: "doughnut",
              data: {
                datasets: [
                  {
                    data: rankingChartMap.members,
                    backgroundColor: CONSTANT.COLOR_PATTERN_7,
                  },
                ],
                labels: rankingChartMap.labels,
              },
              options: {
                plugins: {
                  render: "percentage",
                  labels: {
                    fontColor: "#fff",
                    // arc: true
                  },
                },
              },
            });
          }
        },
        error: function (xhr) {
          loader.hide();
        },
      });
    },

    /**
     * Data analysic and provide increasing or decreasing percentage of each figure
     */
    dataAnalysis: function (data) {
      var prev_total_bill = 0;
      var prev_total_amount = 0;
      var prev_total_discount = 0;

      var total_bill = 0;
      var total_amount = 0;
      var total_discount = 0;

      data.prev_period.forEach(function (item, key) {
        prev_total_bill += item.bills;
        prev_total_amount += item.amount;
        prev_total_discount += item.discount_amount;
      });

      data.current_period.forEach(function (item, key) {
        total_bill += item.bills;
        total_amount += item.amount;
        total_discount += item.discount_amount;
      });

      var bill_percent_html = "";
      var amount_percent_html = "";
      var discount_percent_html = "";
      var bill_percent =
        Math.round(
          ((total_bill - prev_total_bill) /
            (prev_total_bill > 0 ? prev_total_bill : total_bill)) *
            10000
        ) / 100;
      var amount_percent =
        Math.round(
          ((total_amount - prev_total_amount) /
            (prev_total_amount > 0 ? prev_total_amount : total_amount)) *
            10000
        ) / 100;
      var discount_percent =
        Math.round(
          ((total_discount - prev_total_discount) /
            (prev_total_discount > 0 ? prev_total_discount : total_discount)) *
            10000
        ) / 100;
      if (bill_percent < 0) {
        bill_percent_html = `<div style="color: #e21629; font-weight: 550;"><span class="fa fa-arrow-down"></span> ${bill_percent}%</div>`;
      } else {
        bill_percent_html = `<div style="color: #12842c; font-weight: 550;"><span class="fa fa-arrow-up"></span> ${bill_percent}%</div>`;
      }

      if (amount_percent < 0) {
        amount_percent_html = `<div style="color: #e21629; font-weight: 550;"><span class="fa fa-arrow-down"></span> ${amount_percent}%</div>`;
      } else {
        amount_percent_html = `<div style="color: #12842c; font-weight: 550;"><span class="fa fa-arrow-up"></span> ${amount_percent}%</div>`;
      }

      if (discount_percent < 0) {
        discount_percent_html = `<div style="color: #e21629; font-weight: 550;"><span class="fa fa-arrow-down"></span> ${discount_percent}%</div>`;
      } else {
        discount_percent_html = `<div style="color: #12842c; font-weight: 550;"><span class="fa fa-arrow-up"></span> ${discount_percent}%</div>`;
      }

      return JSON.parse(
        JSON.stringify({
          total_bill: total_bill,
          total_amount: total_amount,
          total_discount: total_discount,
          bill_percent: bill_percent_html,
          amount_percent: amount_percent_html,
          discount_percent: discount_percent_html,
        })
      );
    },

    loadContactLineTimeData: function () {
      const self = this;
      const api =
        self.getApp().serviceURL + "/statistic/v1/contact/total_line_time";
      $.ajax({
        url: api,
        data: {
          type: self.dashboardTimeRange,
        },
        type: "GET",
        success: function (response) {
          self.renderLineChart(response, { title: title });
        },
        error: function (xhr) {
          self.getApp().handleError(xhr);
        },
      });
    },

    renderLineChart: function (dataSource, options = {}) {
      // #f59024
      var ctx = this.$el.find("#amount_report");
      var stackedLine = new Chart(ctx, {
        type: "line",
        data: {
          labels: dataSource.map((item, index) => item.date),
          datasets: [
            {
              label: "Khách hàng",
              backgroundColor: "#f59025",
              borderColor: "#f59025",
              data: dataSource.map((item, index) => item.total),
              fill: false,
            },
          ],
        },
        options: {
          responsive: true,
          legend: {
            display: false,
          },
          title: {
            display: false,
            text: "Biểu đồ thành viên",
          },
          hover: {
            mode: "nearest",
            intersect: true,
          },
          tooltips: {
            mode: "index",
            intersect: false,
            callbacks: {
              label: function (tooltipItem, data) {
                let account = dataSource.map((item, index) => item.total)[
                  tooltipItem.index
                ];
                return (
                  "Thành viên: " +
                  TemplateHelper.numberFormat(account ? account : 0)
                );
              },
            },
          },
          scales: {
            xAxes: [
              {
                display: true,
                scaleLabel: {
                  display: true,
                  labelString: options.title
                    ? options.title
                    : "60 ngày gần nhất",
                },
              },
            ],
            yAxes: [
              {
                display: true,
                scaleLabel: {
                  display: true,
                  labelString: "Tổng số khách hàng",
                },
                ticks: {
                  callback: function (label, index, labels) {
                    return TemplateHelper.numberFormat(label ? label : 0);
                  },
                },
              },
            ],
          },
          tooltips: {
            mode: "index",
            intersect: false,
            callbacks: {
              label: function (tooltipItem, data) {
                let account = dataSource.map((item, index) => item.total)[
                  tooltipItem.index
                ];
                return (
                  "Thành viên: " +
                  TemplateHelper.numberFormat(account ? account : 0)
                );
              },
            },
          },
        },
      });
    },

    loadUnCompletedOrder: function () {
      const self = this;
      const inOrderEl = self.$el.find("#app_pending_order");
      inOrderEl.empty();
      $.ajax({
        type: "GET",
        url: self.getApp().serviceURL + "/api/v1/salesorder/in_order",
        data: {
          page: 1,
          page_size: 15,
        },
        success: function (response) {
          if (response && response.data) {
            self.$el.find("#in_order_count").html("(" + response.total + ")");
            response.data.forEach((salesorder, index) => {
              let timeBefore = TemplateHelper.getTimeBefore(
                salesorder.order_time
              );
              $(`<div class="row mb-3" style="box-shadow: 2px 2px 6px -2px;border-radius: 8px;">
								<div class="col-lg-12 pt-3 pb-3">
									<div style="display: flex;justify-content: space-between;align-items: center;">
										<span>Đơn hàng #<a href="#salesorder/model?id=${salesorder.id}">${
                salesorder.salesorder_no
              }</a></span>
										${ORDER_STATUS[salesorder.salesorder_status]}
									</div>
									<p class="text-gray" style="font-size: 12px;">${Helper.timestampToString(
                    salesorder.order_time,
                    "ll"
                  )} - ${timeBefore.time}</p>
									<p class="mb-1" style="font-size: 12px;">${salesorder.workstation_name}</p>
								</div>
							</div>`)
                .hide()
                .appendTo(inOrderEl)
                .fadeIn();
            });
          }
        },
        error: function (xhr) {},
      });
    },

    loadDayRevenues: function () {
      const self = this;
      const dayRevenueEl = this.$el.find("#tbl_day_revenue");
      dayRevenueEl.empty();
      $.ajax({
        type: "GET",
        url: self.getApp().serviceURL + "/statistic/v1/get_day_revenue",
        data: {
          limit: 7,
        },
        success: function (response) {
          response.forEach((el, idx) => {
            let bill_html = "";
            if (el.bill_up == null || el.bill_up >= 0) {
              bill_html = `<span class="text-success"><i class="fas fa-arrow-up mr-1"></i>${TemplateHelper.numberFormat(
                el.bills
              )} (${
                el.bill_up
                  ? TemplateHelper.numberFormat(Math.round(el.bill_up * 100))
                  : ""
              }%)</span>`;
            } else {
              bill_html = `<span class="text-danger"><i class="fas fa-arrow-down mr-1"></i>${TemplateHelper.numberFormat(
                el.bills
              )} (${
                el.bill_up
                  ? TemplateHelper.numberFormat(
                      Math.round(Math.abs(el.bill_up * 100))
                    )
                  : ""
              }%)</span>`;
            }

            let net_amount_html = "";
            if (el.net_amount_up == null || el.net_amount_up >= 0) {
              net_amount_html = `<span class="text-success"><i class="fas fa-arrow-up mr-1"></i>${TemplateHelper.moneyFormat(
                el.net_amount
              )} (${
                el.net_amount_up
                  ? TemplateHelper.numberFormat(
                      Math.round(el.net_amount_up * 100)
                    )
                  : ""
              }%)</span>`;
            } else {
              net_amount_html = `<span class="text-danger"><i class="fas fa-arrow-down mr-1"></i>${TemplateHelper.moneyFormat(
                el.net_amount
              )} (${
                el.net_amount_up
                  ? TemplateHelper.numberFormat(
                      Math.round(Math.abs(el.net_amount_up * 100))
                    )
                  : ""
              }%)</span>`;
            }

            let amount_html = "";
            if (el.amount_up == null || el.amount_up >= 0) {
              amount_html = `<span class="text-success"><i class="fas fa-arrow-up mr-1"></i>${TemplateHelper.moneyFormat(
                el.amount
              )} (${
                el.amount_up
                  ? TemplateHelper.numberFormat(Math.round(el.amount_up * 100))
                  : ""
              }%)</span>`;
            } else {
              amount_html = `<span class="text-danger"><i class="fas fa-arrow-down mr-1"></i>${TemplateHelper.moneyFormat(
                el.amount
              )} (${
                el.amount_up
                  ? TemplateHelper.numberFormat(
                      Math.round(Math.abs(el.amount_up * 100))
                    )
                  : ""
              }%)</span>`;
            }
            $(`<tr>
							<td class="txt-oflo">${el.day}/${el.month}/${el.year}</td>
							<td>${bill_html} </td>
							<td>${net_amount_html}</td>
							<td>${TemplateHelper.moneyFormat(
                el.rank_discount + el.voucher_discount + el.other_discount
              )}</td>
							<td>${amount_html}</td>
						</tr>`)
              .appendTo(dayRevenueEl)
              .fadeIn();
          });
        },
        error: function (xhr) {},
      });
    },
  });
});
