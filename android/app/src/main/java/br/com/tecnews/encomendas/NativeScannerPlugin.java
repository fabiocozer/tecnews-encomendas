package br.com.tecnews.encomendas;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

@CapacitorPlugin(name = "NativeScanner")
public class NativeScannerPlugin extends Plugin {

    @PluginMethod
    public void scan(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Atividade Android indisponível.");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder()
                    .setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS)
                    .enableAutoZoom()
                    .build();

                GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(getActivity(), options);
                scanner
                    .startScan()
                    .addOnSuccessListener(barcode -> {
                        String rawValue = barcode.getRawValue();
                        if (rawValue == null || rawValue.trim().isEmpty()) {
                            rawValue = barcode.getDisplayValue();
                        }
                        JSObject result = new JSObject();
                        result.put("value", rawValue != null ? rawValue.trim() : "");
                        result.put("cancelled", false);
                        call.resolve(result);
                    })
                    .addOnCanceledListener(() -> {
                        JSObject result = new JSObject();
                        result.put("value", "");
                        result.put("cancelled", true);
                        call.resolve(result);
                    })
                    .addOnFailureListener(e -> {
                        String msg = e.getMessage() != null ? e.getMessage() : "Falha no scanner nativo";
                        call.reject(msg);
                    });
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Erro ao abrir scanner nativo");
            }
        });
    }
}
