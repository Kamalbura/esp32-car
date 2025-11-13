package com.esp32.robot.controller;

import android.Manifest;
import android.os.Build;
import android.os.Bundle;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
	private static final int REQUEST_BT_PERMISSIONS = 2025;
	private static final int REQUEST_LOCATION_PERMISSIONS = 2026;

	@Override
	protected void onCreate(Bundle savedInstanceState) {
		super.onCreate(savedInstanceState);
		requestBluetoothPermissionsIfNeeded();
	}

	private void requestBluetoothPermissionsIfNeeded() {
		if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
			List<String> nearbyPermissions = new ArrayList<>();
			addIfMissing(nearbyPermissions, Manifest.permission.BLUETOOTH_SCAN);
			addIfMissing(nearbyPermissions, Manifest.permission.BLUETOOTH_CONNECT);

			if (!nearbyPermissions.isEmpty()) {
				ActivityCompat.requestPermissions(
						this,
						nearbyPermissions.toArray(new String[0]),
						REQUEST_BT_PERMISSIONS
				);
				return;
			}
		}

		requestLocationPermissionsIfNeeded();
	}

	private void requestLocationPermissionsIfNeeded() {
		List<String> locationPermissions = new ArrayList<>();
		addIfMissing(locationPermissions, Manifest.permission.ACCESS_COARSE_LOCATION);
		addIfMissing(locationPermissions, Manifest.permission.ACCESS_FINE_LOCATION);

		if (!locationPermissions.isEmpty()) {
			ActivityCompat.requestPermissions(
					this,
					locationPermissions.toArray(new String[0]),
					REQUEST_LOCATION_PERMISSIONS
			);
			return;
		}

		notifyWebViewPermissionsUpdated();
	}

	private void addIfMissing(List<String> accumulator, String permission) {
		if (ContextCompat.checkSelfPermission(this, permission) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
			accumulator.add(permission);
		}
	}

	@Override
	public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
		super.onRequestPermissionsResult(requestCode, permissions, grantResults);

		if (requestCode == REQUEST_BT_PERMISSIONS) {
			if (areBluetoothPermissionsGranted()) {
				requestLocationPermissionsIfNeeded();
			} else {
				notifyWebViewPermissionsDenied();
			}
			return;
		}

		if (requestCode == REQUEST_LOCATION_PERMISSIONS) {
			if (areLocationPermissionsGranted()) {
				notifyWebViewPermissionsUpdated();
			} else {
				notifyWebViewPermissionsDenied();
			}
			return;
		}

		notifyWebViewPermissionsUpdated();
	}

	private boolean areBluetoothPermissionsGranted() {
		if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
			return true;
		}

		boolean scanGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_SCAN) == android.content.pm.PackageManager.PERMISSION_GRANTED;
		boolean connectGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) == android.content.pm.PackageManager.PERMISSION_GRANTED;

		return scanGranted && connectGranted;
	}

	private boolean areLocationPermissionsGranted() {
		boolean coarseGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
		boolean fineGranted = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED;

		return coarseGranted || fineGranted;
	}

	private void notifyWebViewPermissionsUpdated() {
		getBridge().triggerWindowJSEvent("capacitorBluetoothPermissionsUpdated");
	}

	private void notifyWebViewPermissionsDenied() {
		getBridge().triggerWindowJSEvent("capacitorBluetoothPermissionsDenied");
	}
}
