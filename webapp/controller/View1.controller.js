sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/export/Spreadsheet",
    "sap/ui/model/FilterOperator"
], (Controller, JSONModel, MessageToast, MessageBox, Filter, Spreadsheet, FilterOperator) => {
    "use strict";

    return Controller.extend("com.bpcustomeruploaddata.controller.View1", {

        onInit() {
            let oModel = new JSONModel({

                customers: [],
                total: 0,
                success: 0,
                errors: 0

            });

            this.getView().setModel(oModel, "customerModel");
        },
        // 1. Download Empty Excel Template



        onDownloadTemplate: function () {

            var oBundle = this.getView()
                .getModel("i18n")
                .getResourceBundle();

            let aHeaders = [
                "Customer",
                "Rating Procedure",
                "Rating Scale",
                "Trend",
                "Valid from",
                "Credit Standing"
            ];

            // Convert headers into CSV format
            let sCSV = aHeaders.join(",") + "\r\n";

            // Create CSV Blob
            let oBlob = new Blob(
                ["\uFEFF" + sCSV],
                { type: "text/csv;charset=utf-8;" }
            );

            // Create download link
            let sUrl = URL.createObjectURL(oBlob);

            let oLink = document.createElement("a");
            oLink.href = sUrl;
            oLink.download = oBundle.getText("customerTemplateFileName");

            document.body.appendChild(oLink);
            oLink.click();

            document.body.removeChild(oLink);
            URL.revokeObjectURL(sUrl);

            sap.m.MessageToast.show(
                oBundle.getText("customerTemplateDownloaded")
            );

        },


        processCustomerData: function (aExcelData) {

            let oBundle = this.getView()
                .getModel("i18n")
                .getResourceBundle();

            let aCustomerData = [];
            let oDuplicateCheck = {};

            aExcelData.forEach(function (oRow) {

                let oCustomer = {

                    Customer: String(oRow["Customer"] || "").trim(),

                    RatingProcedure: String(
                        oRow["Rating Procedure"] || ""
                    ).trim(),

                    RatingScale: String(
                        oRow["Rating Scale"] || ""
                    ).trim(),

                    Trend: String(
                        oRow["Trend"] || ""
                    ).trim(),

                    ValidFrom: String(
                        oRow["Valid from"] || ""
                    ).trim(),

                    CreditStanding: String(
                        oRow["Credit Standing"] || ""
                    ).trim(),

                    Status: "",
                    StatusState: "",
                    StatusColor: "",
                    ErrorMessage: ""

                };

                let aErrors = [];

                // Mandatory Field Validation

                if (!oCustomer.Customer) {
                    aErrors.push(oBundle.getText("customerMandatory"));
                }

                if (!oCustomer.RatingProcedure) {
                    aErrors.push(oBundle.getText("ratingProcedureMandatory"));
                }

                if (!oCustomer.RatingScale) {
                    aErrors.push(oBundle.getText("ratingScaleMandatory"));
                }

                if (!oCustomer.Trend) {
                    aErrors.push(oBundle.getText("trendMandatory"));
                }

                if (!oCustomer.ValidFrom) {
                    aErrors.push(oBundle.getText("validFromMandatory"));
                }

                if (!oCustomer.CreditStanding) {
                    aErrors.push(oBundle.getText("creditStandingMandatory"));
                }

                // Duplicate Customer Validation

                if (oCustomer.Customer) {

                    let sCustomer = oCustomer.Customer.toUpperCase();

                    if (oDuplicateCheck[sCustomer]) {

                        aErrors.push(oBundle.getText("duplicateCustomer"));

                    } else {

                        oDuplicateCheck[sCustomer] = true;

                    }
                }

                // Set Status

                if (aErrors.length > 0) {

                    oCustomer.Status = oBundle.getText("statusError");
                    oCustomer.StatusState = "Error";
                    oCustomer.StatusColor = "Error";

                    oCustomer.ErrorMessage = aErrors.join(", ");

                } else {

                    oCustomer.Status = oBundle.getText("statusSuccess");
                    oCustomer.StatusState = "Success";
                    oCustomer.StatusColor = "Success";

                    oCustomer.ErrorMessage = "";

                }

                aCustomerData.push(oCustomer);

            });

            // Calculate Total, Success and Errors

            let iTotal = aCustomerData.length;

            let iSuccess = aCustomerData.filter(function (oCustomer) {
                return oCustomer.Status === oBundle.getText("statusSuccess");
            }).length;

            let iErrors = iTotal - iSuccess;

            // Update JSON Model

            let oModel = this.getView().getModel("customerModel");

            oModel.setProperty("/customers", aCustomerData);
            oModel.setProperty("/total", iTotal);
            oModel.setProperty("/success", iSuccess);
            oModel.setProperty("/errors", iErrors);

            // Display Result

            if (iErrors > 0) {

                MessageBox.warning(
                    oBundle.getText("totalRecords", [iTotal]) +
                    "\n" +
                    oBundle.getText("successfulRecords", [iSuccess]) +
                    "\n" +
                    oBundle.getText("errorRecords", [iErrors])
                );

            } else {

                MessageBox.success(
                    oBundle.getText("allRecordsValidated", [iSuccess])
                );

            }

        },



        onSave: function () {

            let oView = this.getView();

            let oBundle = oView.getModel("i18n").getResourceBundle();

            let oJSONModel = oView.getModel("customerModel");

            let oSaveButton = this.byId("btnSave");

            let aCustomers = oJSONModel.getProperty("/customers");

            // 1. Check uploaded data

            if (!aCustomers || aCustomers.length === 0) {

                MessageBox.warning(
                    oBundle.getText("uploadCustomerFirst")
                );

                return;
            }

            // 2. Filter valid records

            let aValidCustomers = aCustomers.filter(function (oCustomer) {

                return oCustomer.Status === oBundle.getText("statusSuccess");

            });

            if (aValidCustomers.length === 0) {

                MessageBox.error(
                    oBundle.getText("noValidRecords")
                );

                return;
            }

            // 3. Get OData V2 Model

            let oODataModel = oView.getModel("customerModel");

            // 4. Confirm before saving

            MessageBox.confirm(
                oBundle.getText("confirmSaveMessage", [
                    aValidCustomers.length
                ]),
                {

                    title: oBundle.getText("confirmSaveTitle"),

                    onClose: function (sAction) {

                        if (sAction !== MessageBox.Action.OK) {
                            return;
                        }

                        let iSuccess = 0;
                        let iError = 0;
                        let iCompleted = 0;

                        oView.setBusy(true);
                        oSaveButton.setEnabled(false);

                        // 5. Completion handler

                        let fnCheckCompletion = function () {

                            iCompleted++;

                            if (iCompleted === aValidCustomers.length) {

                                oView.setBusy(false);
                                oSaveButton.setEnabled(true);

                                oJSONModel.refresh(true);

                                let sMessage =
                                    oBundle.getText("totalRecords", [
                                        aValidCustomers.length
                                    ]) +
                                    "\n" +
                                    oBundle.getText("successfulRecords", [
                                        iSuccess
                                    ]) +
                                    "\n" +
                                    oBundle.getText("errorRecords", [
                                        iError
                                    ]);

                                if (iError === 0) {

                                    MessageBox.success(
                                        oBundle.getText("allRecordsSaved") +
                                        "\n\n" + sMessage
                                    );

                                } else {

                                    MessageBox.warning(
                                        oBundle.getText("saveCompletedWithErrors") +
                                        "\n\n" + sMessage
                                    );

                                }
                            }
                        };

                        // 6. Save customers individually

                        aValidCustomers.forEach(function (oCustomer) {

                            let oPayload = {

                                Customer: oCustomer.Customer,
                                RatingProcedure: oCustomer.RatingProcedure,
                                RatingScale: oCustomer.RatingScale,
                                Trend: oCustomer.Trend,
                                ValidFrom: oCustomer.ValidFrom,
                                CreditStanding: oCustomer.CreditStanding

                            };

                            oODataModel.create(
                                "/CustomerSet",
                                oPayload,
                                {

                                    success: function (oData) {

                                        iSuccess++;

                                        oCustomer.Status = oBundle.getText("statusSaved");
                                        oCustomer.StatusState = "Success";
                                        oCustomer.StatusColor = "Success";
                                        oCustomer.ErrorMessage = "";

                                        console.log("Customer Created:", oData);

                                        fnCheckCompletion();

                                    },

                                    error: function (oError) {

                                        iError++;

                                        oCustomer.Status = oBundle.getText("statusError");
                                        oCustomer.StatusState = "Error";
                                        oCustomer.StatusColor = "Error";

                                        oCustomer.ErrorMessage =
                                            oBundle.getText("backendSaveFailed");

                                        console.error(
                                            "Customer Creation Failed:",
                                            oError
                                        );

                                        fnCheckCompletion();

                                    }

                                }
                            );

                        });

                    }.bind(this)

                }
            );

        },


        onCancel: function () {

            let oView = this.getView();

            let oBundle = oView.getModel("i18n").getResourceBundle();

            // Get customer model
            let oModel = oView.getModel("customerModel");

            // Get customer data
            let aCustomers = oModel.getProperty("/customers") || [];

            // Check whether table contains data
            if (aCustomers.length === 0) {

                sap.m.MessageToast.show(
                    oBundle.getText("uploadCustomerFirst")
                );

                return;
            }

            // Show confirmation popup
            sap.m.MessageBox.confirm(
                oBundle.getText("confirmCancelMessage"),
                {

                    title: oBundle.getText("confirmCancelTitle"),

                    actions: [
                        sap.m.MessageBox.Action.YES,
                        sap.m.MessageBox.Action.NO
                    ],

                    onClose: function (oAction) {

                        if (oAction === sap.m.MessageBox.Action.YES) {

                            // Clear table data
                            oModel.setProperty("/customers", []);

                            // Reset summary counts
                            oModel.setProperty("/total", 0);
                            oModel.setProperty("/success", 0);
                            oModel.setProperty("/errors", 0);

                            // Success message
                            sap.m.MessageToast.show(
                                oBundle.getText("customerDataCleared")
                            );

                        }

                    }

                }
            );

        },

        onUploadTemplate: function () {

            var oView = this.getView();

            if (!this._oBPCustomerDialog) {

                this._oBPCustomerDialog = sap.ui.xmlfragment(
                    oView.getId(),
                    "com.bpcustomeruploaddata.view.fragment.BPCustomerData",
                    this
                );

                oView.addDependent(this._oBPCustomerDialog);
            }

            this._oBPCustomerDialog.open();
        },

        onDialogUpload: function () {

            var oView = this.getView();

            var oBundle = oView.getModel("i18n").getResourceBundle();

            var oFileUploader = this.byId("bpCustomerFileUploader");

            var oFile = oFileUploader.oFileUpload.files[0];

            // Check Excel file selection
            if (!oFile) {

                sap.m.MessageToast.show(
                    oBundle.getText("selectExcelFile")
                );

                return;
            }

            var that = this;

            var oReader = new FileReader();

            oReader.onload = function (e) {

                var data = new Uint8Array(e.target.result);

                var workbook = XLSX.read(data, {
                    type: "array"
                });

                var worksheet = workbook.Sheets[workbook.SheetNames[0]];

                var aExcelData = XLSX.utils.sheet_to_json(worksheet);

                var oModel = that.getView().getModel("customerModel");

                var aExistingCustomers = oModel.getProperty("/customers") || [];

                var oCustomerMap = {};

                // Existing Customer Validation
                aExistingCustomers.forEach(function (item) {

                    oCustomerMap[String(item.Customer).trim().toUpperCase()] = true;

                });

                var aCustomers = [];

                // Process Excel Records
                aExcelData.forEach(function (item) {

                    var sCustomer = String(item.Customer || "").trim();

                    var sCustomerKey = sCustomer.toUpperCase();

                    var bDuplicate = !sCustomer || oCustomerMap[sCustomerKey];

                    var oCustomer = {

                        Customer: sCustomer,

                        RatingProcedure: item["Rating Procedure"] || "",

                        RatingScale: item["Rating Scale"] || "",

                        Trend: item.Trend || "",

                        ValidFrom: item["Valid from"] || "",

                        CreditStanding: item["Credit Standing"] || "",

                        Status: bDuplicate
                            ? oBundle.getText("statusError")
                            : oBundle.getText("statusSuccess"),

                        StatusState: bDuplicate ? "Error" : "Success",

                        StatusColor: bDuplicate ? "Error" : "Success",

                        ErrorMessage: bDuplicate
                            ? oBundle.getText("duplicateCustomer")
                            : ""

                    };

                    aCustomers.push(oCustomer);

                    if (sCustomer) {

                        oCustomerMap[sCustomerKey] = true;

                    }

                });

                // Update Customer Model
                var aFinalCustomers = aExistingCustomers.concat(aCustomers);

                oModel.setProperty("/customers", aFinalCustomers);

                // Update Summary Counts
                var iTotal = aFinalCustomers.length;

                var iSuccess = aFinalCustomers.filter(function (oCustomer) {

                    return oCustomer.Status === oBundle.getText("statusSuccess");

                }).length;

                var iErrors = iTotal - iSuccess;

                oModel.setProperty("/total", iTotal);
                oModel.setProperty("/success", iSuccess);
                oModel.setProperty("/errors", iErrors);

                // Clear selected Excel file
                oFileUploader.clear();

                // Close dialog
                that._oBPCustomerDialog.close();

                // Success Message
                sap.m.MessageToast.show(
                    oBundle.getText("excelValidationCompleted")
                );

            };

            // File Read Error
            oReader.onerror = function () {

                sap.m.MessageToast.show(
                    oBundle.getText("unableToReadFile")
                );

                oFileUploader.clear();

            };

            oReader.readAsArrayBuffer(oFile);

        },

        onDialogCancel: function () {

            this._oBPCustomerDialog.close();

        },
        onSearchCustomer: function (oEvent) {

            var sQuery = oEvent.getParameter("newValue");

            var oTable = this.byId("customerTable");

            var oBinding = oTable.getBinding("items");

            if (sQuery && sQuery.length > 0) {

                var oFilter = new sap.ui.model.Filter(
                    "Customer",
                    sap.ui.model.FilterOperator.Contains,
                    sQuery
                );

                oBinding.filter([oFilter]);

            } else {

                // Clear filter when search field is empty
                oBinding.filter([]);

            }
        },

        onExportExcel: function () {

            var oView = this.getView();

            var oBundle = oView.getModel("i18n").getResourceBundle();

            var oModel = oView.getModel("customerModel");

            // Get all uploaded customer records
            var aCustomers = oModel
                ? oModel.getProperty("/customers")
                : [];

            // Check whether data exists
            if (!aCustomers || aCustomers.length === 0) {

                sap.m.MessageToast.show(
                    oBundle.getText("noDataToExport")
                );

                return;
            }

            // Define Excel columns
            var aColumns = [

                {
                    label: "Customer",
                    property: "Customer",
                    type: "string"
                },

                {
                    label: "Rating Procedure",
                    property: "RatingProcedure",
                    type: "string"
                },

                {
                    label: "Rating Scale",
                    property: "RatingScale",
                    type: "string"
                },

                {
                    label: "Trend",
                    property: "Trend",
                    type: "string"
                },

                {
                    label: "Valid from",
                    property: "ValidFrom",
                    type: "string"
                },

                {
                    label: "Credit Standing",
                    property: "CreditStanding",
                    type: "string"
                }

            ];

            // Create Excel spreadsheet
            var oSettings = {

                workbook: {
                    columns: aColumns
                },

                dataSource: aCustomers,

                fileName: oBundle.getText("excelFileName"),

                worker: false

            };

            var oSpreadsheet = new sap.ui.export.Spreadsheet(oSettings);

            // Generate and Download Excel
            oSpreadsheet.build()

                .then(function () {

                    sap.m.MessageToast.show(
                        oBundle.getText("excelExportSuccess")
                    );

                })

                .catch(function (oError) {

                    sap.m.MessageToast.show(
                        oBundle.getText("excelExportError")
                    );

                    console.error("Excel Export Error:", oError);

                })

                .finally(function () {

                    oSpreadsheet.destroy();

                });

        },


    });
});